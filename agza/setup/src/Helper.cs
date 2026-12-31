// أول تشغيل ونقل الداتا وصور الأصناف: سيرفر صغير على 127.0.0.1 بس، من ورا بوابة البرنامج على /setup/api/.
// أول خطوة: يوزر الصيانة (مرة واحدة، والدفتر لسه من غير يوزرات). كل اللي بعدها: الصيانة بس (مفتاح دخولها بيتسأل عنه في الدفتر)، والمالك لأ.
// محتاج كود تفعيل ومقفول = مفيش حاجة هنا بتشتغل.
// ولو فيه شغل اتعمل من البرنامج نفسه: النقل مابيبدأش غير بموافقة صريحة، والشغل ده بيتحفظ في نسخة احتياطية قبلها.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

public static class Helper {
  class Req { public string Method, Path, Query; public Dictionary<string, string> H = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase); public Stream Body; public long Length = -1; }
  class Fail : Exception { public int Code; public bool Work; public Fail(int c, string m) : base(m) { Code = c; } }
  static readonly object Gate = new object();
  static string Conf { get { return Path.Combine(App.Root, "conf"); } }
  static string Ready { get { return Path.Combine(Conf, "ready.txt"); } }
  static string LogF(string n) { return Path.Combine(App.Logs, n); }

  public static int Run() {
    var l = new TcpListener(IPAddress.Loopback, App.Port("helperPort")); l.ExclusiveAddressUse = true;
    try { l.Start(); } catch (SocketException) { return 3; }                       // واحد تاني شغال
    while (true) { var c = l.AcceptTcpClient(); var t = new Thread(() => { try { using (c) Serve(c); } catch (Exception e) { if (!(e is IOException) && !(e is SocketException)) App.Log("serve: " + e); } }); t.IsBackground = true; t.Start(); }
  }

  static string Line(Stream s) {
    var sb = new StringBuilder(); int c, n = 0;
    while ((c = s.ReadByte()) >= 0) { if (++n > 16384) throw new Fail(431, "طلب كبير"); if (c == '\n') break; if (c != '\r') sb.Append((char)c); }
    return c < 0 && sb.Length == 0 ? null : sb.ToString();
  }
  static void Serve(TcpClient c) {
    c.NoDelay = true; c.ReceiveTimeout = 120000; c.SendTimeout = 60000;
    var s = new BufferedStream(c.GetStream(), 1 << 16); var w = c.GetStream();
    string l = Line(s); if (l == null) return; string[] p = l.Split(' '); if (p.Length < 3) return;
    var r = new Req { Method = p[0] }; int q = p[1].IndexOf('?'); r.Path = q < 0 ? p[1] : p[1].Substring(0, q); r.Query = q < 0 ? "" : p[1].Substring(q + 1);
    int heads = 0; while (!string.IsNullOrEmpty(l = Line(s))) { if (++heads > 100) return; int i = l.IndexOf(':'); if (i > 0) r.H[l.Substring(0, i).Trim()] = l.Substring(i + 1).Trim(); }
    string v; long len; if (r.H.TryGetValue("Content-Length", out v) && long.TryParse(v, out len)) r.Length = len;
    r.Body = r.H.TryGetValue("Transfer-Encoding", out v) && v.ToLowerInvariant().Contains("chunked") ? (Stream)new Chunked(s) : new Limited(s, Math.Max(0, r.Length));
    if (r.H.TryGetValue("Expect", out v)) { byte[] go = Encoding.ASCII.GetBytes("HTTP/1.1 100 Continue\r\n\r\n"); w.Write(go, 0, go.Length); }
    int code = 200; object body;
    try { Guard(r); body = Route(r); }
    catch (Fail e) { code = e.Code; body = Json.Of("error", e.Message, "work", e.Work); }
    catch (AgzaError e) { code = 400; body = Json.Of("error", e.Message); }
    catch (Exception e) { App.Log(r.Path + ": " + e); code = 500; body = Json.Of("error", "حصلت مشكلة في الجهاز. التفاصيل في logs\\setup.log"); }
    byte[] b = body is byte[] ? (byte[])body : App.Utf8.GetBytes(body is string ? (string)body : Json.Str(body));
    byte[] h = Encoding.ASCII.GetBytes("HTTP/1.1 " + code + " X\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: " + b.Length + "\r\nConnection: close\r\n\r\n");
    w.Write(h, 0, h.Length); w.Write(b, 0, b.Length); w.Flush();
    // اللي لسه ماتقراش من الطلب (رفع اترفض): يتقرا شوية عشان المتصفح ياخد الرد بدل «الاتصال اتقطع»
    try { c.Client.Shutdown(SocketShutdown.Send); var junk = new byte[65536]; var until = DateTime.UtcNow.AddSeconds(3); while (DateTime.UtcNow < until && s.Read(junk, 0, junk.Length) > 0) { } } catch { }
  }
  class Limited : Stream {
    readonly Stream s; long left; public Limited(Stream x, long n) { s = x; left = n; }
    public override int Read(byte[] b, int o, int n) { if (left <= 0) return 0; int k = s.Read(b, o, (int)Math.Min(n, left)); left -= k; return k; }
    public long Left { get { return left; } }
    public override bool CanRead { get { return true; } } public override bool CanSeek { get { return false; } } public override bool CanWrite { get { return false; } }
    public override long Length { get { throw new NotSupportedException(); } } public override long Position { get { throw new NotSupportedException(); } set { throw new NotSupportedException(); } }
    public override void Flush() { } public override long Seek(long o, SeekOrigin r) { throw new NotSupportedException(); } public override void SetLength(long v) { throw new NotSupportedException(); } public override void Write(byte[] b, int o, int n) { throw new NotSupportedException(); }
  }
  class Chunked : Stream {
    readonly Stream s; long left = 0; bool first = true, done; public Chunked(Stream x) { s = x; }
    public bool Done { get { return done; } }
    public override int Read(byte[] b, int o, int n) {
      if (done) return 0;
      if (left == 0) { if (!first) Line(s); first = false; string l = Line(s); if (l == null) throw new IOException("cut"); int i = l.IndexOf(';'); left = long.Parse((i < 0 ? l : l.Substring(0, i)).Trim(), NumberStyles.HexNumber); if (left == 0) { Line(s); done = true; return 0; } }
      int k = s.Read(b, o, (int)Math.Min(n, left)); if (k <= 0) throw new IOException("cut"); left -= k; return k;
    }
    public override bool CanRead { get { return true; } } public override bool CanSeek { get { return false; } } public override bool CanWrite { get { return false; } }
    public override long Length { get { throw new NotSupportedException(); } } public override long Position { get { throw new NotSupportedException(); } set { throw new NotSupportedException(); } }
    public override void Flush() { } public override long Seek(long o, SeekOrigin r) { throw new NotSupportedException(); } public override void SetLength(long v) { throw new NotSupportedException(); } public override void Write(byte[] b, int o, int n) { throw new NotSupportedException(); }
  }

  // ---------------------------------------------------------------- مين اللي بيطلب
  static void Guard(Req r) {
    string host; r.H.TryGetValue("Host", out host); string port = App.Port("webPort").ToString();
    if (host != "127.0.0.1:" + port && host != "localhost:" + port && host != "127.0.0.1:" + App.Port("helperPort")) throw new Fail(403, "من البرنامج نفسه بس");
    string o; if (r.H.TryGetValue("Origin", out o) && o != "http://127.0.0.1:" + port && o != "http://localhost:" + port) throw new Fail(403, "من البرنامج نفسه بس");
    if (r.Method != "GET") { string x; if (!r.H.TryGetValue("X-Agza", out x)) throw new Fail(403, "من البرنامج نفسه بس"); }     // موقع تاني مايقدرش يبعت الهيدر ده من غير إذن
  }
  static bool Has(string role) { return App.Sql(App.Book, "select exists (select 1 from ph.staff where role = '" + role + "' and active)") == "t"; }
  static bool Locked() { return App.Sql(App.Book, "select coalesce((auth.lic_state() ->> 'locked')::boolean, false)") == "t"; }
  static void Unlocked() { if (Locked()) throw new Fail(423, "أجزا محتاج كود تفعيل"); }
  static string lastOk = ""; static DateTime lastAt;
  static void Maint(Req r) {
    string a; if (!r.H.TryGetValue("Authorization", out a)) throw new Fail(401, "ادخل بيوزر الصيانة الأول");
    lock (Gate) if (a == lastOk && DateTime.UtcNow - lastAt < TimeSpan.FromSeconds(60)) return;
    string body;
    try {
      var q = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + App.Port("apiPort") + "/rpc/my_access"); q.Method = "POST"; q.Proxy = null; q.Timeout = 20000; q.ContentType = "application/json"; q.Headers["Authorization"] = a;
      using (var s = q.GetRequestStream()) s.Write(new[] { (byte)'{', (byte)'}' }, 0, 2);
      using (var p = q.GetResponse()) using (var s = new StreamReader(p.GetResponseStream(), Encoding.UTF8)) body = s.ReadToEnd();
    } catch (WebException e) {                                                        // الدفتر بيتبدّل أو لسه بيقوم ≠ الدخول انتهى: الشاشة تسأل تاني بدل ما تطلب الباسوورد
      var h = e.Response as HttpWebResponse; int c = h == null ? 0 : (int)h.StatusCode;
      if (c == 423) throw new Fail(423, "أجزا محتاج كود تفعيل"); if (c >= 400 && c < 500) throw new Fail(401, "ادخل بيوزر الصيانة الأول"); throw new Fail(503, "أجزا بيقوم، ثواني");
    }
    if (body.Trim() == "null" || body.Trim() == "" || Json.Get(Json.Obj(body), "role") != "maint") throw new Fail(403, "دي شغلانة الصيانة: ادخل بيوزر الصيانة");
    lock (Gate) { lastOk = a; lastAt = DateTime.UtcNow; }
  }
  // الشغل اللي اتعمل من البرنامج نفسه بعد ما الدفتر اتجهّز أو اتنقل (setup\work.sql). فاضي = مفيش
  static string Work() { return App.Sql(App.Book, "select setup.work() ->> 'what'"); }
  static void CanImport(Req r) { Maint(r); if (!Has("owner")) throw new Fail(409, "اكتب بيانات الصيدلية والمالك الأول"); string v, w = Work(); if (w != "" && !(r.H.TryGetValue("X-Agza-Replace", out v) && v == "1")) throw new Fail(409, "فيه شغل اتعمل على أجزا (" + w + ")، والنقل بيبدأ دفتر جديد مكانه") { Work = true }; if (Running()) throw new Fail(409, "فيه نقل شغال دلوقتي"); }

  // ---------------------------------------------------------------- الشغل اللي في الخلفية
  static Dictionary<string, object> Job() {
    for (int i = 0; i < 20; i++) {
      try { string f = LogF("job.json"); if (!File.Exists(f)) { if (i < 4) { Thread.Sleep(50); continue; } return Json.Of("state", "none"); }      /* لحظة تبديل الملف بيختفي */  string t; using (var x = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) using (var s = new StreamReader(x, Encoding.UTF8)) t = s.ReadToEnd(); var j = Json.Obj(t); if (Json.Get(j, "state") == "running" && !Alive(j)) { j["state"] = "failed"; j["error"] = (Json.Get(j, "kind") == "update" ? "التحديث" : "النقل") + " وقف في النص (الجهاز اتقفل أو البرنامج اتقفل). دوس «جرّب تاني»"; } return j; }
      catch (IOException) { Thread.Sleep(50); } catch (ArgumentException) { Thread.Sleep(50); }
    }
    return Json.Of("state", "running", "step", "");
  }
  // رقم التشغيلة ووقت بدايتها: الرقم لوحده ممكن ياخده برنامج تاني بعد ريستارت
  static bool Alive(Dictionary<string, object> j) {
    int p; DateTime at; if (!int.TryParse(Json.Get(j, "pid"), out p)) return false;
    try {
      using (var x = Process.GetProcessById(p)) return !x.HasExited && x.ProcessName.StartsWith("powershell", StringComparison.OrdinalIgnoreCase)
        && (!DateTime.TryParse(Json.Get(j, "start"), System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out at) || Math.Abs((x.StartTime - at).TotalMinutes) < 10);
    } catch { return false; }
  }
  static bool Running() { return Json.Get(Job(), "state") == "running"; }
  // «وقّف النقل»: قبل «آخر خطوة» بس (الدفتر الحالي لسه ماحدش لمسه). بيقفل التشغيلة وكل اللي فتحته، وبعدها «clean» بيمسح الدفتر اللي كان بيتجهّز واللي اتفك.
  // nostop.txt: الشاشة والتشغيلة بيتسابقوا على إنشائه (newbook.ps1: Set-Hold)، واللي يسبق هو اللي يكمّل. فالدفتر مابيتقطعش وهو بيتبدّل
  static void StopJob() {
    lock (Gate) {
      var j = Job(); string kind = Json.Get(j, "kind"), pid = Json.Get(j, "pid"), hold = LogF("nostop.txt");
      if (Json.Get(j, "state") != "running" || pid == "" || (kind != "analyse" && kind != "run")) throw new Fail(409, "مفيش نقل شغال");
      try { File.Open(hold, FileMode.CreateNew).Close(); } catch (IOException) { throw new Fail(409, "الخطوة دي ماينفعش تقف في نصها: استنى شوية"); }
      App.Run("taskkill.exe", "/PID " + pid + " /T /F"); for (int i = 0; i < 100 && Alive(j); i++) Thread.Sleep(100);
      if (Alive(j)) { File.Delete(hold); throw new Fail(500, "النقل مارضيش يقف. جرّب تاني"); }
      App.Log("النقل اتوقف من الشاشة: " + Json.Get(j, "step")); Start("clean", "clean");
    }
  }
  static void Start(string what, string kind) {
    lock (Gate) {
      if (Running()) throw new Fail(409, "فيه نقل شغال دلوقتي");
      var psi = new ProcessStartInfo("powershell.exe", "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + App.Q(Path.Combine(App.Web, @"agza\setup\import.ps1")) + " -Do " + what) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = App.Root };
      psi.EnvironmentVariables.Remove("PGPASSWORD");
      File.Delete(LogF("nostop.txt")); var p = Process.Start(psi);
      File.WriteAllText(LogF("job.json"), Json.Str(Json.Of("kind", kind, "state", "running", "step", "بيبدأ", "pct", 0, "pid", p.Id, "start", DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"))), App.Utf8);
    }
  }
  // «تحديث البرنامج» (update.ps1): بيقفل السيرفر ده نفسه ويقوّمه تاني، فبيشتغل من غير ما يورث منه حاجة (البورت كان بيفضل ممسوك معاه)
  static void Update() {
    lock (Gate) {
      if (Running()) throw new Fail(409, "فيه نقل شغال دلوقتي: استنى لما يخلص");
      File.Delete(LogF("nostop.txt"));
      var p = Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + App.Q(Path.Combine(App.Web, @"agza\setup\update.ps1"))) { UseShellExecute = true, WindowStyle = ProcessWindowStyle.Hidden, WorkingDirectory = App.Root });
      File.WriteAllText(LogF("job.json"), Json.Str(Json.Of("kind", "update", "state", "running", "step", "بيشوف آخر إصدار", "pct", 0, "pid", p.Id, "start", DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"))), App.Utf8);
    }
  }
  static Dictionary<string, object> Read(Req r) {
    var ms = new MemoryStream(); var b = new byte[65536]; int n; while ((n = r.Body.Read(b, 0, b.Length)) > 0) { ms.Write(b, 0, n); if (ms.Length > 8 << 20) throw new Fail(413, "طلب كبير"); }
    try { return ms.Length == 0 ? new Dictionary<string, object>() : Json.Obj(Encoding.UTF8.GetString(ms.ToArray())); } catch (ArgumentException) { throw new Fail(400, "طلب مش مفهوم"); }
  }
  static string Q(Req r, string k) { foreach (string x in r.Query.Split('&')) { int i = x.IndexOf('='); if (i > 0 && x.Substring(0, i) == k) return Uri.UnescapeDataString(x.Substring(i + 1).Replace("+", " ")); } return ""; }
  static string FileOr(string n, string none) { string f = LogF(n); return File.Exists(f) ? File.ReadAllText(f, Encoding.UTF8) : none; }
  static string In { get { return Path.Combine(App.Uploads, "in"); } }
  static void Wipe(string d) { try { if (Directory.Exists(d)) Directory.Delete(d, true); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
  static string SafeName(string n) { n = Path.GetFileName(n.Replace('/', '\\')); n = Regex.Replace(n, "[<>:\"|?*\\x00-\\x1f]", "_").Trim(' ', '.'); return n == "" ? "backup" : n.Length > 120 ? n.Substring(n.Length - 120) : n; }

  static object Route(Req r) {
    string p = r.Path.StartsWith("/setup/api/") ? r.Path.Substring(11) : "";
    if (r.Method == "GET") switch (p) {
      case "status": {
        bool own = Has("owner"); bool ready = File.Exists(Ready);
        return Json.Of("ready", ready, "owner", own, "maint", Has("maint"), "locked", Locked(), "pharmacy", own ? App.Sql(App.Book, "select pharmacy_name from ph.settings where id = 1") : "", "version", Version, "worked", own && Work() != "", "job", Json.Get(Job(), "state"));
      }
      case "job": Maint(r); lock (Gate) return Job();      // وهو بيتوقف من الشاشة: يستنى لحد ما يخلص
      case "work": Maint(r); return Json.Of("what", Work());
      case "found": Maint(r); return FileOr("found.json", "{}");
      case "guess": Maint(r); return FileOr("guess.json", "{}");
      case "review": Maint(r); return FileOr("review.json", "{}");
      case "photos": return Photos.Map();
    }
    else if (r.Method == "POST") switch (p) {
      case "maint": Unlocked(); return NewMaint(Read(r));
      case "owner": Maint(r); return NewOwner(Read(r));
      case "upload": {
        CanImport(r); string name = SafeName(Q(r, "name")); int i, of; if (!int.TryParse(Q(r, "i"), out i)) i = 0; if (!int.TryParse(Q(r, "n"), out of)) of = 1; if (i == 0) Wipe(In); Directory.CreateDirectory(In); string f = Path.Combine(In, name);
        var d = new DriveInfo(Path.GetPathRoot(Path.GetFullPath(In))); if (r.Length > 0 && d.AvailableFreeSpace < r.Length * 2 + (1L << 30)) throw new Fail(507, "المساحة اللي على الهارد مش كفاية للنسخة دي");
        long n = 0; using (var w = File.Create(f)) { var b = new byte[1 << 17]; int k; while ((k = r.Body.Read(b, 0, b.Length)) > 0) { w.Write(b, 0, k); n += k; } }
        if (r.Length >= 0 && n != r.Length) { Wipe(In); throw new Fail(400, "الملف ماوصلش كامل: جرّب تاني"); }
        if (n == 0) throw new Fail(400, "الملف فاضي");
        long at; if (long.TryParse(Q(r, "t"), out at) && at > 0 && at < 4102444800000L) try { File.SetLastWriteTimeUtc(f, new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(at)); } catch (IOException) { }      // تاريخ النسخة: بيه بيتعرف الأحدث
        if (i == of - 1) Request(of > 1 ? "path" : "file", of > 1 ? In : f); return Json.Of("ok", true);
      }
      case "link": {
        var b = Read(r); CanImport(r); string u = Json.Get(b, "url").Trim().Trim('"'); if (u == "") throw new Fail(400, "الزق الرابط الأول");
        if (u.StartsWith("file:///", StringComparison.OrdinalIgnoreCase)) u = new Uri(u).LocalPath;
        if (Regex.IsMatch(u, @"^[A-Za-z]:(/|$)")) u = (u + (u.Length == 2 ? "/" : "")).Replace('/', '\\');      // D:/نسخ أو D: لوحدها
        if (Regex.IsMatch(u, @"^([A-Za-z]:\\|\\\\)")) { if (!File.Exists(u) && !Directory.Exists(u)) throw new Fail(400, "المكان ده مش موجود على الجهاز"); Request("path", u); }
        else { Uri x; if (!Uri.TryCreate(u.Contains("://") ? u : "https://" + u, UriKind.Absolute, out x) || (x.Scheme != "http" && x.Scheme != "https") || !x.Host.Contains(".")) throw new Fail(400, "ده مش رابط: الزقه كله من أول https"); Request("url", x.AbsoluteUri); }
        return Json.Of("ok", true);
      }
      case "stop": Maint(r); StopJob(); return Json.Of("ok", true);
      case "update": Maint(r); Update(); return Json.Of("ok", true);
      case "again": CanImport(r); if (!File.Exists(LogF("request.json"))) throw new Fail(400, "مفيش نسخة: هاتها من الأول"); Start("analyse", "analyse"); return Json.Of("ok", true);
      // ضبط مايكروسوفت للهارد اللي قطاعه أكبر من 4096 (بيتطلب من الشاشة بس، والويندوز بيسأل قبله). بيشتغل بعد ريستارت
      case "disk": {
        Maint(r);
        try {
          using (var reg = Process.Start(new ProcessStartInfo("reg.exe", "add HKLM\\SYSTEM\\CurrentControlSet\\Services\\stornvme\\Parameters\\Device /v ForcedPhysicalSectorSizeInBytes /t REG_MULTI_SZ /d \"* 4095\" /f") { UseShellExecute = true, Verb = "runas", WindowStyle = ProcessWindowStyle.Hidden })) {
            reg.WaitForExit(); if (reg.ExitCode != 0) throw new Fail(500, "الضبط مااتكتبش في الويندوز (رقم " + reg.ExitCode + ")");
          }
        } catch (System.ComponentModel.Win32Exception) { throw new Fail(400, "الويندوز ماسمحش. دوس تاني ووافق لما يسألك"); }
        App.Log("disk: ForcedPhysicalSectorSizeInBytes = * 4095"); return Json.Of("ok", true);
      }
      case "password": { var b = Read(r); CanImport(r); var q = Json.Obj(FileOr("request.json", "{}")); q["password"] = Json.Get(b, "password"); File.WriteAllText(LogF("request.json"), Json.Str(q), App.Utf8); Start("analyse", "analyse"); return Json.Of("ok", true); }
      case "run": { var b = Read(r); CanImport(r); var m = Json.Sub(b, "map"); if (m != null) File.WriteAllText(LogF("map.json"), Json.Str(m), App.Utf8); Start("run", "run"); return Json.Of("ok", true); }
      case "empty": Maint(r); if (Running()) throw new Fail(409, "فيه نقل شغال دلوقتي"); if (App.Sql(App.Book, "select exists (select 1 from ph.import_runs)") == "t") { CanImport(r); Start("empty", "empty"); return Json.Of("ok", true, "job", true); } return Json.Of("ok", true, "job", false);
      // الجهاز اتسلّم: مفتاح الصيانة اللي مفتوح بيتقفل (auth.lic_ready)، والمالك بيدخل بحسابه
      case "finish": {
        Maint(r); if (Running()) throw new Fail(409, "فيه نقل شغال دلوقتي"); if (!Has("owner")) throw new Fail(409, "اكتب بيانات الصيدلية والمالك الأول");
        var o = App.Rows(App.Book, "select u.username, u.must_change::text from ph.staff s join auth.users u on u.id = s.user_id where s.role = 'owner' and s.active order by s.no limit 1").First();
        Directory.CreateDirectory(Conf); File.WriteAllText(Ready, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")); Start("clean", "clean"); App.Sql(App.Book, "select auth.lic_ready()"); lock (Gate) lastOk = "";
        return Json.Of("ok", true, "owner", o[0], "temp", o[1] == "true");
      }
    }
    throw new Fail(404, "مفيش");
  }
  static void Request(string how, string what) { File.WriteAllText(LogF("request.json"), Json.Str(Json.Of(how, what)), App.Utf8); Start("analyse", "analyse"); }
  static string version; static string Version { get { if (version == null) { string f = Path.Combine(App.Web, "version.txt"); version = File.Exists(f) ? File.ReadAllText(f).Trim() : ""; } return version; } }

  static object NewMaint(Dictionary<string, object> b) {
    string name = Json.Get(b, "name").Trim(), user = Json.Get(b, "username").Trim().ToLowerInvariant(), pw = Json.Get(b, "password");
    if (name.Length < 2 || name.Length > 80) throw new Fail(400, "اكتب اسمك");
    if (!Regex.IsMatch(user, @"^[a-z0-9._-]{3,30}$")) throw new Fail(400, "اسم الدخول: حروف إنجليزي أو أرقام، من 3 لحد 30، من غير مسافات");
    if (pw.Length < 8) throw new Fail(400, "كلمة السر: 8 حروف أو أكتر");
    lock (Gate) {
      if (Has("maint") || Has("owner")) throw new Fail(409, "فيه يوزر صيانة خلاص: ادخل بيه");
      App.Sql(App.Book, "select auth.bootstrap_maint(" + App.Lit(user) + "," + App.Lit(pw) + "," + App.Lit(name) + ")");
    }
    return Json.Of("ok", true);
  }
  static object NewOwner(Dictionary<string, object> b) {
    string mob = Regex.Replace(Txt.Digits(Json.Get(b, "mobile")), @"[\s-]", ""), ph = Json.Get(b, "pharmacy").Trim(), tel = Txt.Digits(Json.Get(b, "phone")).Trim(), ad = Json.Get(b, "address").Trim(), name = Json.Get(b, "name").Trim(), user = Json.Get(b, "username").Trim().ToLowerInvariant(), pw = Json.Get(b, "password");
    if (ph.Length < 2 || ph.Length > 80) throw new Fail(400, "اكتب اسم الصيدلية");
    if (tel != "" && !Regex.IsMatch(tel, @"^[0-9+][0-9 \-]{4,19}$")) throw new Fail(400, "رقم التليفون فيه حاجة غلط");
    if (name.Length < 2 || name.Length > 80) throw new Fail(400, "اكتب اسم المالك");
    if (!Regex.IsMatch(mob, @"^(\+?20)?01[0125][0-9]{8}$")) throw new Fail(400, "موبايل المالك 11 رقم ويبدأ بـ 01");
    if (!Regex.IsMatch(user, @"^[a-z0-9._-]{3,30}$")) throw new Fail(400, "اسم الدخول: حروف إنجليزي أو أرقام، من 3 لحد 30، من غير مسافات");
    if (pw.Length < 8) throw new Fail(400, "كلمة السر: 8 حروف أو أكتر");
    lock (Gate) {
      if (Has("owner")) throw new Fail(409, "فيه مالك خلاص");
      App.Sql(App.Book, "begin; select auth.bootstrap_owner(" + App.Lit(user) + "," + App.Lit(pw) + "," + App.Lit(name) + ");\n" +
        "update auth.users set must_change = true where username = " + App.Lit(user) + "; update auth.lic set owner_phone = " + App.Lit("0" + mob.Substring(mob.Length - 10)) + "; select ph.maint_add('بيانات الصيدلية وحساب المالك');\n" +
        "update ph.settings set pharmacy_name = " + App.Lit(ph) + ", tel = " + (tel == "" ? "null" : App.Lit(tel)) + ", address = " + (ad == "" ? "null" : App.Lit(ad.Length > 300 ? ad.Substring(0, 300) : ad)) + " where id = 1;\n" +
        "update ph.branches set phone = ph.norm_phone(" + App.Lit(tel) + "), address = " + (ad == "" ? "null" : App.Lit(ad.Length > 300 ? ad.Substring(0, 300) : ad)) + " where id = 1; commit;");
    }
    return Json.Of("ok", true);
  }
}

// صور الأصناف: صورة الصنف بتظهر في الكارت لو اسمه مطابق بالظبط لاسم صنف عندنا ليه صورة (القايمة = بصمة الاسم ← ملف الصورة).
// مفيش تقريب ولا تشابه: صورة دوا عمرها ما تطلع على دوا تاني
public static class Photos {
  static string cache; static DateTime at; static readonly object G = new object();
  public static string Key(string name) { using (var a = System.Security.Cryptography.SHA1.Create()) return BitConverter.ToString(a.ComputeHash(Encoding.UTF8.GetBytes(Regex.Replace((name ?? "").ToUpperInvariant(), @"\s+", " ").Trim()))).Replace("-", "").Substring(0, 16).ToLowerInvariant(); }
  public static string Map() {
    lock (G) {
      if (cache != null && DateTime.UtcNow - at < TimeSpan.FromMinutes(5)) return cache;
      string f = Path.Combine(App.Web, @"agza\img\items\names.json"); if (!File.Exists(f)) return "{}";
      var idx = Json.Obj(File.ReadAllText(f, Encoding.UTF8)); var o = new Dictionary<string, object>(); object v;
      foreach (var r in App.Rows(App.Book, "select id, name_en from ph.items")) if (idx.TryGetValue(Key(r[1]), out v)) o[r[0]] = v;
      at = DateTime.UtcNow; return cache = Json.Str(o);
    }
  }
}
