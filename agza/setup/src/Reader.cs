// قراية أي نسخة ← جداول خام في الدفتر الجديد: imp_raw.tabs / imp_raw.cols / imp_raw.t1, t2 … (كل الخانات نص).
// كل قاري بيزق صفوف لـ Sink، والـ Sink بيكتبها ملفات CSV وبعدين COPY مرة واحدة. النسخة نفسها مابيتكتبش فيها حاجة.
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.OleDb;
using System.Data.SqlClient;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;

public class Tab { public int Id; public string Name; public List<string> Cols; public long Rows; public string File; public StreamWriter W; public bool Cut; }

public class Sink {
  public const long MaxRows = 3000000;
  readonly string dir;
  public readonly Dictionary<string, Tab> Tabs = new Dictionary<string, Tab>(StringComparer.OrdinalIgnoreCase);
  readonly List<Tab> open = new List<Tab>();
  long total;
  public Sink(string d) { dir = d; Directory.CreateDirectory(d); }
  public Tab Begin(string name, IEnumerable<string> cols) {
    Tab t;
    if (Tabs.TryGetValue(name, out t)) return t;
    t = new Tab { Id = Tabs.Count + 1, Name = name, Cols = cols.Take(1200).ToList() };
    t.File = Path.Combine(dir, "t" + t.Id + ".csv");
    Tabs[name] = t; return t;
  }
  public void Row(Tab t, IList<string> v) {
    if (t.Rows >= MaxRows) { t.Cut = true; return; }
    if (t.W == null) {
      if (open.Count >= 60) { open[0].W.Close(); open[0].W = null; open.RemoveAt(0); }
      t.W = new StreamWriter(t.File, true, App.Utf8, 1 << 16); open.Add(t);
    }
    int n = t.Cols.Count; bool any = false;
    var o = new string[n];
    for (int i = 0; i < n && i < v.Count; i++) { string s = v[i]; if (s == null) continue; if (s.Length > 500) s = s.Substring(0, 500); s = s.Trim(); if (s.Length > 0) any = true; o[i] = s; }
    if (!any) return;
    Csv.Write(t.W, o); t.Rows++; total++;
    if (total % 200000 == 0) App.Progress(-1, "قرا " + total.ToString("N0", CultureInfo.InvariantCulture) + " سطر");
  }
  public int Finish(string db) {
    foreach (var t in Tabs.Values) if (t.W != null) { t.W.Close(); t.W = null; }
    var full = Tabs.Values.Where(t => t.Rows > 0).ToList();
    if (full.Count == 0) throw new AgzaError("النسخة اتفتحت، بس مفيهاش أي جدول عليه داتا");
    var sb = new StringBuilder("drop schema if exists imp_raw cascade; create schema imp_raw;\n" +
      "create table imp_raw.tabs (id int primary key, name text, n bigint, cut boolean); create table imp_raw.cols (tab int, no int, name text, primary key (tab, no));\n");
    foreach (var t in full) {
      sb.Append("insert into imp_raw.tabs values (" + t.Id + "," + App.Lit(t.Name) + "," + t.Rows + "," + (t.Cut ? "true" : "false") + ");\n");
      sb.Append("insert into imp_raw.cols values " + string.Join(",", t.Cols.Select((c, i) => "(" + t.Id + "," + (i + 1) + "," + App.Lit(c) + ")")) + ";\n");
      sb.Append("create unlogged table imp_raw.t" + t.Id + " (" + string.Join(",", t.Cols.Select((c, i) => "c" + (i + 1) + " text")) + ");\n");
    }
    App.Sql(db, sb.ToString());
    int k = 0;
    foreach (var t in full) {
      App.CopyIn(db, "imp_raw.t" + t.Id, t.File); File.Delete(t.File); k++;
      App.Progress(60 + 35.0 * k / full.Count, "بيحط الجداول: " + k + " من " + full.Count);
    }
    App.Sql(db, "analyze");
    return full.Count;
  }
}

public static class Reader {
  public static int Run(string kind, string src, string db, string password) {
    string dir = Path.Combine(App.Uploads, "read-" + System.Diagnostics.Process.GetCurrentProcess().Id);
    var s = new Sink(dir);
    try {
      App.Progress(1, "بيقرا النسخة");
      One(kind, src, s, password, "");
      Console.Out.WriteLine("@T " + s.Finish(db));
      return 0;
    } finally { try { Directory.Delete(dir, true); } catch { } }
  }
  static void One(string kind, string src, Sink s, string password, string prefix) {
    switch (kind) {
      case "mssql": Mssql(src, s); break;
      case "access": case "access-new": Access(src, s, password, kind == "access-new"); break;
      case "xls": Xls(src, s, prefix); break;
      case "sqlite": Sqlite.Read(src, s); break;
      case "sqltext": using (var r = Open(src)) new SqlText(r, s).Run(); break;
      case "pgdump": PgDump(src, s); break;
      case "xlsx": Xlsx.Read(src, s, prefix); break;
      case "csv": Grid.Csv(src, s, prefix); break;
      case "dbf": Dbf.Read(src, s, prefix.Trim() != "" ? prefix.Trim() : Path.GetFileNameWithoutExtension(src)); break;
      case "folder": {                 // كل ملف = جدول لوحده باسمه. ملفين بنفس الاسم (فولدر لكل سنة مثلًا) كل واحد باسم فولدره، والأحدث الأول
        var fs = new List<string[]>();
        foreach (string f in Unpack.Walk(src)) { string why, k = Unpack.Kind(f, out why); if (k == "dbf" || k == "csv" || k == "xlsx" || k == "xls") fs.Add(new[] { f, k }); }
        fs = fs.OrderByDescending(x => new FileInfo(x[0]).Length).Take(400).OrderByDescending(x => File.GetLastWriteTimeUtc(x[0])).ToList();
        string root = Path.GetFullPath(src).TrimEnd('\\') + "\\"; var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var x in fs) {
          string stem = Path.GetFileNameWithoutExtension(x[0]), full = Path.GetFullPath(x[0]).Substring(root.Length), name = stem;
          if (fs.Count(y => string.Equals(Path.GetFileNameWithoutExtension(y[0]), stem, StringComparison.OrdinalIgnoreCase)) > 1) name = full.Substring(0, full.Length - Path.GetExtension(full).Length);
          if (!used.Add(name)) { name = full; used.Add(name); }
          One(x[1], x[0], s, password, name + " ");
        }
        break;
      }
      default: throw new AgzaError("النوع ده مش مدعوم: " + kind);
    }
  }
  public static StreamReader Open(string f) {
    byte[] b = new byte[(int)Math.Min(new FileInfo(f).Length, 1 << 20)];
    using (var x = File.OpenRead(f)) { int n = 0, k; while (n < b.Length && (k = x.Read(b, n, b.Length - n)) > 0) n += k; }
    return new StreamReader(f, Unpack.Enc(b), true, 1 << 16);
  }
  public static string Val(object v) {
    if (v == null || v is DBNull) return null;
    if (v is DateTime) { var d = (DateTime)v; return d.ToString(d.TimeOfDay == TimeSpan.Zero ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture); }
    if (v is bool) return (bool)v ? "1" : "0";
    if (v is byte[]) return null;
    if (v is double) return ((double)v).ToString("0.##########", CultureInfo.InvariantCulture);
    if (v is float) return ((double)(float)v).ToString("0.######", CultureInfo.InvariantCulture);
    if (v is decimal) return ((decimal)v).ToString("0.##########", CultureInfo.InvariantCulture);
    return Convert.ToString(v, CultureInfo.InvariantCulture);
  }

  // ---------------------------------------------------------------- SQL Server (القاعدة رجعت خلاص): src = السيرفر|القاعدة
  static void Mssql(string src, Sink s) {
    string[] p = src.Split('|');
    using (var cn = new SqlConnection("Server=" + p[0] + ";Database=" + p[1] + ";Integrated Security=SSPI;Connect Timeout=60")) {
      cn.Open();
      var tabs = new List<string[]>();
      using (var c = new SqlCommand("select s.name, t.name, sum(p.rows) from sys.tables t join sys.schemas s on s.schema_id = t.schema_id join sys.partitions p on p.object_id = t.object_id and p.index_id in (0,1) where t.is_ms_shipped = 0 group by s.name, t.name having sum(p.rows) > 0 order by t.name", cn))
      using (var r = c.ExecuteReader()) while (r.Read()) tabs.Add(new[] { r.GetString(0), r.GetString(1) });
      int k = 0;
      foreach (var t in tabs) {
        string full = "[" + t[0].Replace("]", "]]") + "].[" + t[1].Replace("]", "]]") + "]";
        var cols = new List<string>(); var sel = new List<string>();
        using (var c = new SqlCommand("select c.name, ty.name from sys.columns c join sys.types ty on ty.user_type_id = c.system_type_id and ty.system_type_id = ty.user_type_id where c.object_id = object_id(@t) order by c.column_id", cn)) {
          c.Parameters.AddWithValue("@t", full);
          using (var r = c.ExecuteReader()) while (r.Read()) {
            string ty = r.GetString(1);
            if (ty == "image" || ty == "varbinary" || ty == "binary" || ty == "timestamp" || ty == "xml") continue;
            cols.Add(r.GetString(0)); sel.Add("[" + r.GetString(0).Replace("]", "]]") + "]");
          }
        }
        k++;
        if (cols.Count == 0) continue;
        var tab = s.Begin(t[0] == "dbo" ? t[1] : t[0] + "." + t[1], cols);
        using (var c = new SqlCommand("select top (" + (Sink.MaxRows + 1) + ") " + string.Join(",", sel) + " from " + full, cn)) {
          c.CommandTimeout = 0;
          using (var r = c.ExecuteReader()) { var v = new object[cols.Count]; var o = new string[cols.Count]; while (r.Read()) { r.GetValues(v); for (int i = 0; i < v.Length; i++) o[i] = Val(v[i]); s.Row(tab, o); } }
        }
        App.Progress(5 + 55.0 * k / tabs.Count, "بيقرا الجداول: " + k + " من " + tabs.Count);
      }
    }
  }

  // ---------------------------------------------------------------- Access وExcel القديم (Jet: 32 بت بس، وموجود في كل ويندوز)
  static OleDbConnection Ole(string cs) {
    var cn = new OleDbConnection(cs);
    try { cn.Open(); return cn; } catch { cn.Dispose(); throw; }
  }
  static void Access(string f, Sink s, string password, bool ace) {
    OleDbConnection cn = null; string last = "", first = null;
    foreach (string p in ace ? new[] { "Microsoft.ACE.OLEDB.16.0", "Microsoft.ACE.OLEDB.12.0" } : new[] { "Microsoft.Jet.OLEDB.4.0", "Microsoft.ACE.OLEDB.12.0" }) {
      try { cn = Ole("Provider=" + p + ";Data Source=" + f + ";Mode=Read;" + (password != "" ? "Jet OLEDB:Database Password=" + password + ";" : "")); break; }
      catch (OleDbException e) {
        last = e.Message; int code = e.Errors.Count > 0 ? e.Errors[0].SQLState == "3031" ? 3031 : 0 : 0;
        if (code == 3031 || last.IndexOf("password", StringComparison.OrdinalIgnoreCase) >= 0) throw new AgzaError("النسخة مقفولة بكلمة سر (Access)");
      } catch (InvalidOperationException e) { last = e.Message; }
      first = first ?? last;                                            // المحرك مش متسطب
    }
    if (cn == null) throw new AgzaError(ace
      ? "النسخة Access حديثة (accdb) ومحرك Access مش على الجهاز. احفظها من Access بصيغة mdb، أو صدّر الجداول إكسل"
      : "ملف Access مافتحش: " + first);
    using (cn) {
      var tabs = cn.GetOleDbSchemaTable(OleDbSchemaGuid.Tables, new object[] { null, null, null, "TABLE" }).Rows.Cast<DataRow>().Select(r => (string)r["TABLE_NAME"]).Where(n => !n.StartsWith("MSys") && !n.StartsWith("~")).ToList();
      int k = 0;
      foreach (string t in tabs) {
        k++;
        using (var c = new OleDbCommand("select * from [" + t + "]", cn))
        using (var r = c.ExecuteReader()) {
          var idx = Enumerable.Range(0, r.FieldCount).Where(i => r.GetFieldType(i) != typeof(byte[])).ToList();
          var tab = s.Begin(t, idx.Select(i => r.GetName(i)));
          while (r.Read()) s.Row(tab, idx.Select(i => Val(r.GetValue(i))).ToList());
        }
        App.Progress(5 + 55.0 * k / Math.Max(1, tabs.Count), "بيقرا الجداول: " + k + " من " + tabs.Count);
      }
    }
  }
  static void Xls(string f, Sink s, string prefix) {
    OleDbConnection cn;
    try { cn = Ole("Provider=Microsoft.Jet.OLEDB.4.0;Data Source=" + f + ";Extended Properties=\"Excel 8.0;HDR=NO;IMEX=1\""); }
    catch (Exception e) { throw new AgzaError("ملف الإكسل القديم (xls) مافتحش. افتحه في إكسل واحفظه xlsx. (" + e.Message + ")"); }
    using (cn) {
      foreach (string t in cn.GetOleDbSchemaTable(OleDbSchemaGuid.Tables, null).Rows.Cast<DataRow>().Select(r => (string)r["TABLE_NAME"]).Where(n => n.TrimEnd('\'').EndsWith("$")).ToList())
        using (var c = new OleDbCommand("select * from [" + t.Trim('\'') + "]", cn))
        using (var r = c.ExecuteReader()) {
          var g = new Grid(s, prefix + t.Trim('\'').TrimEnd('$')); var v = new object[r.FieldCount];
          while (r.Read()) { r.GetValues(v); g.Add(v.Select(Val).ToList()); }
          g.End();
        }
    }
  }
  static void PgDump(string f, Sink s) {
    App.Progress(3, "بيقرا نسخة PostgreSQL");
    using (var p = App.Spawn(Path.Combine(App.PgBin, "pg_restore.exe"), "--data-only --no-owner --no-acl -f - " + App.Q(f), false)) {   // نص بس: مابيتنفذش منها حاجة
      var e = p.StandardError.ReadToEndAsync();
      new SqlText(p.StandardOutput, s).Run();
      p.WaitForExit();
      if (p.ExitCode != 0 && s.Tabs.Count == 0) throw new AgzaError("نسخة PostgreSQL مافتحتش: " + e.Result.Trim());
    }
  }
}

// جدول من غير أسماء خانات مضمونة (إكسل / CSV): سطر العناوين بيتعرف من شكله
public class Grid {
  readonly Sink s; readonly string name; readonly List<IList<string>> head = new List<IList<string>>(); Tab tab;
  public Grid(Sink sink, string n) { s = sink; name = n.Trim() == "" ? "جدول" : n.Trim(); }
  public void Add(IList<string> r) {
    if (tab != null) { s.Row(tab, r); return; }
    if (r.All(string.IsNullOrWhiteSpace)) return;
    head.Add(r); if (head.Count >= 30) Decide();
  }
  public void End() { if (tab == null && head.Count > 0) Decide(); }
  static bool Num(string v) { double d; return double.TryParse(v.Replace(",", ""), NumberStyles.Any, CultureInfo.InvariantCulture, out d); }
  void Decide() {
    int width = head.Max(r => r.Count), at = -1;
    for (int i = 0; i < head.Count && i < 20 && at < 0; i++) {
      var c = head[i].Where(v => !string.IsNullOrWhiteSpace(v)).ToList();
      if (c.Count < 2 || c.Any(Num) || c.Distinct().Count() < c.Count) continue;
      int next = i + 1 < head.Count ? head[i + 1].Count(v => !string.IsNullOrWhiteSpace(v)) : 0;
      if (next == 0 || c.Count * 2 >= next) at = i;
    }
    var cols = new List<string>();
    for (int i = 0; i < width; i++) {
      string h = at >= 0 && i < head[at].Count ? (head[at][i] ?? "").Trim() : "";
      if (h == "") h = "عمود " + (i + 1);
      string u = h; int k = 2; while (cols.Contains(u, StringComparer.OrdinalIgnoreCase)) u = h + " " + k++;
      cols.Add(u);
    }
    tab = s.Begin(name, cols);
    for (int i = at + 1; i < head.Count; i++) s.Row(tab, head[i]);
    head.Clear();
  }
  public static char Delimiter(string t) {
    var lines = t.Split('\n').Select(l => l.TrimEnd('\r')).Where(l => l.Trim() != "").Take(20).ToList();
    if (lines.Count < 2) return '\0';
    char best = '\0'; double top = 0;
    foreach (char c in new[] { ',', ';', '\t', '|' }) {
      var n = lines.Select(l => l.Count(x => x == c)).ToList(); double avg = n.Average();
      if (avg < 1) continue; double same = n.Count(x => Math.Abs(x - avg) <= avg * 0.34 + 0.5) / (double)n.Count;
      if (same >= 0.7 && avg * same > top) { top = avg * same; best = c; }
    }
    return best;
  }
  public static void Csv(string f, Sink s, string prefix) {
    char sep; using (var r = Reader.Open(f)) { var b = new char[200000]; int n = r.ReadBlock(b, 0, b.Length); sep = Delimiter(new string(b, 0, n)); }
    if (sep == '\0') throw new AgzaError("ملف CSV من غير خانات واضحة");
    using (var r = Reader.Open(f)) { var g = new Grid(s, prefix.Trim() != "" ? prefix : Path.GetFileNameWithoutExtension(f)); string[] v; while ((v = global::Csv.Read(r, sep)) != null) g.Add(v); g.End(); }
  }
}

// dBase / FoxPro
public static class Dbf {
  public static bool Is(byte[] b, long len) {
    if (b.Length < 65) return false;
    int v = b[0]; if (!(v == 2 || v == 3 || v == 0x30 || v == 0x31 || v == 0x32 || v == 0x43 || v == 0x83 || v == 0x8B || v == 0xF5 || v == 0xFB)) return false;
    if (b[2] < 1 || b[2] > 12 || b[3] < 1 || b[3] > 31) return false;
    long n = BitConverter.ToUInt32(b, 4), h = BitConverter.ToUInt16(b, 8), r = BitConverter.ToUInt16(b, 10);
    return h >= 65 && r > 1 && Math.Abs(h + n * r - len) <= 2 + r;
  }
  public static void Read(string f, Sink s, string name) {
    using (var x = new BufferedStream(File.OpenRead(f), 1 << 20)) {
      var h = new byte[32]; x.Read(h, 0, 32);
      long n = BitConverter.ToUInt32(h, 4); int hl = BitConverter.ToUInt16(h, 8), rl = BitConverter.ToUInt16(h, 10);
      Encoding e; switch (h[29]) { case 0x01: case 0x02: case 0x03: case 0x57: case 0x7E: case 0: e = Encoding.GetEncoding(1256); break; default: e = Encoding.GetEncoding(1256); break; }
      var fields = new List<object[]>(); var d = new byte[32];
      for (int at = 32; at + 32 <= hl; at += 32) { x.Read(d, 0, 32); if (d[0] == 0x0D) break; int z = Array.IndexOf(d, (byte)0, 0, 11); fields.Add(new object[] { e.GetString(d, 0, z < 0 ? 11 : z), (char)d[11], (int)d[16] }); }
      x.Position = hl; var t = s.Begin(name, fields.Select(q => (string)q[0])); var b = new byte[rl];
      for (long i = 0; i < n; i++) {
        int got = 0, k; while (got < rl && (k = x.Read(b, got, rl - got)) > 0) got += k; if (got < rl) break;
        if (b[0] == (byte)'*') continue;                                   // ممسوح
        var row = new List<string>(); int p = 1;
        foreach (var q in fields) {
          int len = (int)q[2]; char ty = (char)q[1];
          if (ty == 'I' && len == 4) row.Add(BitConverter.ToInt32(b, p).ToString(CultureInfo.InvariantCulture));
          else if (ty == 'B' && len == 8) row.Add(Reader.Val(BitConverter.ToDouble(b, p)));
          else if (ty == 'Y' && len == 8) row.Add(Reader.Val(BitConverter.ToInt64(b, p) / 10000m));
          else if (ty == 'T' && len == 8) { int j = BitConverter.ToInt32(b, p); row.Add(j > 1721426 && j < 5373484 ? Reader.Val(new DateTime(1, 1, 1).AddDays(j - 1721426)) : null); }
          else {
            string v = ty == 'M' || ty == 'G' || ty == 'P' ? null : e.GetString(b, p, len).Trim('\0', ' ');
            if (ty == 'D' && v != null && v.Length == 8) v = v.Substring(0, 4) + "-" + v.Substring(4, 2) + "-" + v.Substring(6, 2);
            row.Add(v);
          }
          p += len;
        }
        s.Row(t, row);
      }
    }
  }
}

// SQLite: المكتبة اللي مع ويندوز 10 (winsqlite3.dll)
public static class Sqlite {
  const string D = "winsqlite3.dll";
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_open_v2(byte[] f, out IntPtr db, int flags, IntPtr vfs);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_close(IntPtr db);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_prepare_v2(IntPtr db, byte[] sql, int n, out IntPtr st, IntPtr tail);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_step(IntPtr st);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_finalize(IntPtr st);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_column_count(IntPtr st);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_column_type(IntPtr st, int i);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern IntPtr sqlite3_column_text(IntPtr st, int i);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern int sqlite3_column_bytes(IntPtr st, int i);
  [DllImport(D, CallingConvention = CallingConvention.StdCall)] static extern IntPtr sqlite3_column_name(IntPtr st, int i);
  static string U(IntPtr p, int n) { if (p == IntPtr.Zero) return null; if (n < 0) { n = 0; while (Marshal.ReadByte(p, n) != 0) n++; } var b = new byte[n]; Marshal.Copy(p, b, 0, n); return Encoding.UTF8.GetString(b); }
  static IEnumerable<string[]> Q(IntPtr db, string sql, Action<string[]> names) {
    IntPtr st; if (sqlite3_prepare_v2(db, Encoding.UTF8.GetBytes(sql + "\0"), -1, out st, IntPtr.Zero) != 0) throw new AgzaError("ملف SQLite مافتحش: تالف أو متشفر");
    try {
      int n = sqlite3_column_count(st), rc;
      if (names != null) names(Enumerable.Range(0, n).Select(i => U(sqlite3_column_name(st, i), -1)).ToArray());
      while ((rc = sqlite3_step(st)) == 100) yield return Enumerable.Range(0, n).Select(i => sqlite3_column_type(st, i) >= 4 ? null : U(sqlite3_column_text(st, i), sqlite3_column_bytes(st, i))).ToArray();
      if (rc != 101) throw new AgzaError("ملف SQLite مافتحش: تالف أو متشفر");
    } finally { sqlite3_finalize(st); }
  }
  // النوع 4 = بيانات (صورة): بتتساب، و5 = فاضي. النص في SQLite نوعه 3
  public static void Read(string f, Sink s) {
    IntPtr db; if (sqlite3_open_v2(Encoding.UTF8.GetBytes(f + "\0"), out db, 1, IntPtr.Zero) != 0) throw new AgzaError("ملف SQLite مافتحش");
    try {
      var tabs = Q(db, "select name from sqlite_master where type = 'table' and name not like 'sqlite_%'", null).Select(r => r[0]).ToList(); int k = 0;
      foreach (string t in tabs) {
        Tab tab = null;
        foreach (var r in Q(db, "select * from \"" + t.Replace("\"", "\"\"") + "\"", c => tab = s.Begin(t, c))) s.Row(tab, r);
        App.Progress(5 + 55.0 * ++k / tabs.Count, "بيقرا الجداول: " + k + " من " + tabs.Count);
      }
    } finally { sqlite3_close(db); }
  }
}
