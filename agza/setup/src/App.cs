// أجزا (نسخة التسطيب) — Agza.exe: برنامج واحد بأكتر من شغلانة:
//   Agza.exe                       : الأيقونة: يتأكد إن البرامج شغالة ويفتح شباك أجزا
//   Agza.exe --serve               : أول تشغيل ونقل الداتا وصور الأصناف (127.0.0.1 بس، من ورا البوابة على /setup/api)
//   Agza.exe --unpack <ملف> <فولدر>: يفك الضغط ويعرف نوع النسخة
//   Agza.exe --read <نوع> <مصدر> <قاعدة> : يقرا أي نسخة لجداول خام (imp_raw) في الدفتر الجديد
//   Agza.exe --guess <قاعدة> <ملف>  : يقترح فين الأصناف والأسعار والرصيد والعملاء والموردين
//   Agza.exe --stage <قاعدة> <خريطة>: ينقل اللي اتأكد عليه لـ stage
// بيتبني بالمترجم اللي مع الويندوز (csc، C# 5)، ومرة تانية 32 بت باسم Agza32.exe لملفات Access وExcel القديمة.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net.Sockets;
using System.Text;
using System.Web.Script.Serialization;

public class AgzaError : Exception { public AgzaError(string m) : base(m) { } }

public static class App {
  public static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
  public static string Exe { get { return System.Reflection.Assembly.GetExecutingAssembly().Location; } }
  static string root;
  public static string Root { get { if (root == null) root = Environment.GetEnvironmentVariable("AGZA_ROOT") ?? Path.GetDirectoryName(Exe); return root; } }
  public static string Web { get { return Path.Combine(Root, "web"); } }
  public static string Logs { get { return Path.Combine(Root, "logs"); } }
  public static string Uploads { get { return Path.Combine(Root, "uploads"); } }
  public static string PgBin { get { return Path.Combine(Root, @"bin\pg\pgsql\bin"); } }

  static Dictionary<string, object> cfg;
  public static Dictionary<string, object> Cfg {
    get {
      if (cfg == null) {
        string f = Path.Combine(Root, "product.json");
        cfg = File.Exists(f) ? Json.Obj(File.ReadAllText(f, Encoding.UTF8)) : new Dictionary<string, object>();
      }
      return cfg;
    }
  }
  public static void Reload() { cfg = null; }
  public static int Port(string k) { return Convert.ToInt32(Cfg.ContainsKey(k) ? Cfg[k] : 0, CultureInfo.InvariantCulture); }
  public static string Book { get { return Cfg.ContainsKey("db") ? (string)Cfg["db"] : "agza"; } }

  public static void Log(string m) {
    try { File.AppendAllText(Path.Combine(Logs, "setup.log"), DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + m + "\r\n", Utf8); } catch { }
  }
  public static bool Listening(int port) {
    if (port <= 0) return false;
    using (var c = new TcpClient()) {
      try { return c.ConnectAsync("127.0.0.1", port).Wait(700) && c.Connected; } catch { return false; }
    }
  }

  // ---------------------------------------------------------------- برامج تانية
  public class Result { public int Code; public string Out, Err; }
  public static Process Spawn(string exe, string args, bool stdin) {
    var p = new ProcessStartInfo(exe, args);
    p.UseShellExecute = false; p.CreateNoWindow = true;
    p.RedirectStandardOutput = true; p.RedirectStandardError = true; p.RedirectStandardInput = stdin;
    p.StandardOutputEncoding = Encoding.UTF8; p.StandardErrorEncoding = Encoding.UTF8;
    return Process.Start(p);
  }
  public static Result Run(string exe, string args) {
    using (var p = Spawn(exe, args, false)) {
      var e = p.StandardError.ReadToEndAsync();
      string o = p.StandardOutput.ReadToEnd();
      p.WaitForExit();
      return new Result { Code = p.ExitCode, Out = o, Err = e.Result };
    }
  }
  public static string Q(string s) { return "\"" + s + "\""; }

  // ---------------------------------------------------------------- الدفتر (psql). كلمة السر في بيئة البرنامج بس
  static bool pgReady;
  static void PgEnv() {
    if (pgReady) return;
    Environment.SetEnvironmentVariable("PGPASSWORD", File.ReadAllText(Path.Combine(Root, @"secrets\postgres.txt")).Trim());
    Environment.SetEnvironmentVariable("PGCLIENTENCODING", "UTF8");
    Environment.SetEnvironmentVariable("PGOPTIONS", "-c client_min_messages=warning");
    pgReady = true;
  }
  static string PsqlArgs(string db) { return "-h 127.0.0.1 -p " + Port("pgPort") + " -U postgres -d " + db + " -v ON_ERROR_STOP=1 -q -X"; }
  static string PsqlExe { get { return Path.Combine(PgBin, "psql.exe"); } }
  static string Reason(string err) {
    foreach (string l in err.Split('\n')) { int i = l.IndexOf("ERROR:"); if (i >= 0) return l.Substring(i + 6).Trim(); }
    return err.Trim();
  }
  // SQL من stdin: مابيتكتبش في ملف ولا في سطر الأوامر
  public static string Sql(string db, string sql) {
    PgEnv();
    using (var p = Spawn(PsqlExe, PsqlArgs(db) + " -tA -f -", true)) {
      var e = p.StandardError.ReadToEndAsync();
      var o = p.StandardOutput.ReadToEndAsync();
      byte[] b = Utf8.GetBytes(sql + "\n");
      try { p.StandardInput.BaseStream.Write(b, 0, b.Length); p.StandardInput.Close(); } catch (IOException) { }
      p.WaitForExit();
      if (p.ExitCode != 0) throw new AgzaError(Reason(e.Result));
      return o.Result.TrimEnd('\r', '\n');
    }
  }
  // صفوف (CSV) من الدفتر
  public static List<string[]> Rows(string db, string select) {
    string s = Sql(db, "copy (" + select + ") to stdout with (format csv)");
    var list = new List<string[]>();
    using (var r = new StringReader(s)) { string[] row; while ((row = Csv.Read(r, ',')) != null) list.Add(row); }
    return list;
  }
  // ملف CSV كامل ← جدول
  public static void CopyIn(string db, string target, string file) {
    PgEnv();
    using (var p = Spawn(PsqlExe, PsqlArgs(db) + " -c \"copy " + target + " from stdin with (format csv)\"", true)) {
      var e = p.StandardError.ReadToEndAsync();
      var o = p.StandardOutput.ReadToEndAsync();
      try { using (var f = File.OpenRead(file)) f.CopyTo(p.StandardInput.BaseStream, 1 << 20); p.StandardInput.Close(); } catch (IOException) { }
      p.WaitForExit();
      if (p.ExitCode != 0) throw new AgzaError(Reason(e.Result));
    }
  }
  public static string Lit(string s) { return s == null ? "null" : "'" + s.Replace("'", "''") + "'"; }

  // اللي شغّلنا (PowerShell) بيقرا السطور دي: @P نسبة نص
  public static void Progress(double pct, string text) {
    Console.Out.WriteLine("@P " + pct.ToString("0.#", CultureInfo.InvariantCulture) + " " + text); Console.Out.Flush();
  }

  [STAThread]
  // زي books.ps1: فولدر TEMP بحروف مش في لغة الجهاز بيوقّع قارئ الإكسل القديم. البرامج اللي بنشغّلها بتاخده مننا
  static void Temp() {
    if (!Array.Exists(Path.GetTempPath().ToCharArray(), c => c > 127)) return;
    string t = Directory.CreateDirectory(Path.Combine(Logs, "tmp")).FullName; Environment.SetEnvironmentVariable("TEMP", t); Environment.SetEnvironmentVariable("TMP", t);
  }
  static int Main(string[] a) {
    try {
      if (a.Length > 0) { var w = new StreamWriter(Console.OpenStandardOutput(), Utf8); w.AutoFlush = true; Console.SetOut(w); w = new StreamWriter(Console.OpenStandardError(), Utf8); w.AutoFlush = true; Console.SetError(w); }
      Temp(); string cmd = a.Length > 0 ? a[0] : "";
      switch (cmd) {
        case "": case "--open": return Launcher.Run();
        case "--serve": return Helper.Run();
        case "--unpack": Console.Out.WriteLine(Json.Str(Unpack.Run(a[1], a[2]))); return 0;
        case "--fetch": Console.Out.WriteLine(Json.Str(Fetch.Run(a[1], a[2], a.Length > 3 ? a[3] : "النسخة"))); return 0;
        case "--read": return Reader.Run(a[1], a[2], a[3], a.Length > 4 ? a[4] : "");
        case "--guess": File.WriteAllText(a[2], Json.Str(Guess.Run(a[1])), Utf8); return 0;
        case "--stage": Console.Out.WriteLine(Json.Str(Stage.Run(a[1], Json.Obj(File.ReadAllText(a[2], Encoding.UTF8))))); return 0;
      }
      Console.Error.WriteLine("?"); return 2;
    } catch (Exception e) {
      Exception x = e; while (x is AggregateException && x.InnerException != null) x = x.InnerException;
      Log((a.Length > 0 ? a[0] : "open") + ": " + x);
      if (a.Length > 0) Console.Error.WriteLine(x is AgzaError ? x.Message : x.GetType().Name + ": " + x.Message);
      return 1;
    }
  }
}

public static class Json {
  static JavaScriptSerializer S() { var s = new JavaScriptSerializer(); s.MaxJsonLength = int.MaxValue; s.RecursionLimit = 100; return s; }
  public static string Str(object o) { return S().Serialize(o); }
  public static Dictionary<string, object> Obj(string s) { return (Dictionary<string, object>)S().DeserializeObject(s) ?? new Dictionary<string, object>(); }
  public static string Get(IDictionary<string, object> o, string k) { object v; return o != null && o.TryGetValue(k, out v) && v != null ? Convert.ToString(v, CultureInfo.InvariantCulture) : ""; }
  public static Dictionary<string, object> Sub(IDictionary<string, object> o, string k) { object v; return o != null && o.TryGetValue(k, out v) ? v as Dictionary<string, object> : null; }
  public static Dictionary<string, object> Of(params object[] kv) {
    var d = new Dictionary<string, object>(); for (int i = 0; i + 1 < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1]; return d;
  }
}

public static class Csv {
  // سطر CSV كامل (الخانة ممكن يكون جواها سطور)، null = خلص
  public static string[] Read(TextReader r, char sep) {
    int c = r.Read(); if (c < 0) return null;
    var row = new List<string>(); var sb = new StringBuilder(); bool q = false, was = false;
    while (true) {
      if (q) {
        if (c < 0) break;
        if (c == '"') { if (r.Peek() == '"') { sb.Append('"'); r.Read(); } else q = false; } else sb.Append((char)c);
      } else if (c == '"' && sb.Length == 0) { q = true; was = true; }
      else if (c == sep) { row.Add(sb.Length == 0 && !was ? "" : sb.ToString()); sb.Length = 0; was = false; }
      else if (c == '\n' || c < 0) break;
      else if (c == '\r') { if (r.Peek() == '\n') r.Read(); break; }
      else sb.Append((char)c);
      c = r.Read();
    }
    row.Add(sb.ToString());
    return row.ToArray();
  }
  public static void Write(TextWriter w, IList<string> v) {
    for (int i = 0; i < v.Count; i++) {
      if (i > 0) w.Write(',');
      string s = v[i]; if (string.IsNullOrEmpty(s)) continue;
      w.Write('"');
      for (int k = 0; k < s.Length; k++) { char c = s[k]; if (c == '\0') continue; if (c == '"') w.Write('"'); w.Write(c); }
      w.Write('"');
    }
    w.Write('\n');
  }
}
