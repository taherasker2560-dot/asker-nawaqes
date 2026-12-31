// نوع النسخة من أول الملف نفسه (مش من اسمه)، وفك الضغط لحد ما نوصل لملف الداتا
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;

public static class Unpack {
  // kind: mssql-bak, mssql-mdf, access, access-new, sqlite, pgdump, sqltext, xlsx, xls, csv, dbf, folder, gz, zip, arc, bad
  public static string Kind(string f, out string why) {
    why = "";
    var fi = new FileInfo(f);
    if (fi.Length == 0) { why = "الملف فاضي"; return "bad"; }
    byte[] b = new byte[(int)Math.Min(fi.Length, 1 << 20)];
    using (var s = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) { int n = 0, k; while (n < b.Length && (k = s.Read(b, n, b.Length - n)) > 0) n += k; }
    string a = Encoding.ASCII.GetString(b, 0, Math.Min(64, b.Length)), ext = fi.Extension.ToLowerInvariant();
    if (b.Length > 3 && b[0] == 0x1F && b[1] == 0x8B) return "gz";
    if (a.StartsWith("PK\x03\x04", StringComparison.Ordinal)) {
      try {
        using (var z = ZipFile.OpenRead(f)) {
          if (z.Entries.Any(e => e.FullName.Equals("xl/workbook.xml", StringComparison.OrdinalIgnoreCase))) return "xlsx";
          if (z.Entries.Any(e => e.FullName.Equals("xl/workbook.bin", StringComparison.OrdinalIgnoreCase))) { why = "ملف إكسل من نوع xlsb: افتحه في إكسل واحفظه xlsx"; return "bad"; }
        }
      } catch (InvalidDataException) { why = "ملف مضغوط ناقص أو تالف"; return "bad"; }
      return "zip";
    }
    if (a.StartsWith("Rar!", StringComparison.Ordinal) || (b.Length > 6 && b[0] == 0x37 && b[1] == 0x7A && b[2] == 0xBC && b[3] == 0xAF)) return "arc";
    if (a.StartsWith("TAPE", StringComparison.Ordinal) || a.StartsWith("MSSQLBAK", StringComparison.Ordinal)) return "mssql-bak";
    if (b.Length > 8192 && b[0] == 1 && b[1] == 0x0F) return "mssql-mdf";
    if (a.IndexOf("Standard Jet DB", StringComparison.Ordinal) == 4) return "access";
    if (a.IndexOf("Standard ACE DB", StringComparison.Ordinal) == 4) return "access-new";
    if (a.StartsWith("SQLite format 3", StringComparison.Ordinal)) return "sqlite";
    if (a.StartsWith("PGDMP", StringComparison.Ordinal)) return "pgdump";
    if (b.Length > 8 && b[0] == 0xD0 && b[1] == 0xCF && b[2] == 0x11 && b[3] == 0xE0) {
      if (ext == ".xls" || Find(b, "W\0o\0r\0k\0b\0o\0o\0k\0") || ext == "") return "xls";
      why = "ملف أوفيس قديم مش إكسل"; return "bad";
    }
    if (a.StartsWith("EXPORT:V", StringComparison.Ordinal) || a.IndexOf("EXPORT:V", StringComparison.Ordinal) == 3) { why = "دي نسخة أوراكل (Oracle)، أجزا مابيقراهاش. صدّر الأصناف والعملاء من البرنامج القديم ملف إكسل"; return "bad"; }
    if (ext == ".fdb" || ext == ".gdb" || ext == ".fbk" || ext == ".gbk") { why = "دي نسخة Firebird / Interbase، أجزا مابيقراهاش. صدّر الأصناف والعملاء من البرنامج القديم ملف إكسل"; return "bad"; }
    if (ext == ".frm" || ext == ".ibd" || ext == ".myd" || ext == ".myi") { why = "ده ملف داخلي من MySQL. محتاج نسخة sql (dump) من البرنامج القديم، أو ملف إكسل"; return "bad"; }
    if (ext == ".ldf") { why = "ده ملف السجل (ldf). محتاج الملف اللي جنبه: mdf أو النسخة الاحتياطية bak"; return "bad"; }
    if (Dbf.Is(b, fi.Length)) return "dbf";
    string t = Text(b);
    if (t != null) {
      string u = t.ToUpperInvariant();
      if (u.Contains("INSERT INTO") || u.Contains("INSERT [") || u.Contains("CREATE TABLE") || (u.Contains("COPY ") && u.Contains("FROM STDIN"))) return "sqltext";
      if (ext == ".sql") return "sqltext";
      if (Grid.Delimiter(t) != '\0') return "csv";
      why = "ملف كتابة عادي ومفيهوش جدول"; return "bad";
    }
    why = "نوع الملف مش معروف، أو النسخة مقفولة بكلمة سر أو متشفرة"; return "bad";
  }
  static bool Find(byte[] b, string s) {
    byte[] p = Encoding.ASCII.GetBytes(s);
    for (int i = 0; i + p.Length < b.Length; i++) { int k = 0; while (k < p.Length && b[i + k] == p[k]) k++; if (k == p.Length) return true; }
    return false;
  }
  // نص؟ (UTF-16 بعلامته، UTF-8، أو Windows-1256): مفيهوش بايتات تحكم
  public static string Text(byte[] b) {
    if (b.Length > 2 && b[0] == 0xFF && b[1] == 0xFE) return Encoding.Unicode.GetString(b, 2, (b.Length - 2) & ~1);
    if (b.Length > 2 && b[0] == 0xFE && b[1] == 0xFF) return Encoding.BigEndianUnicode.GetString(b, 2, (b.Length - 2) & ~1);
    int bad = 0; for (int i = 0; i < b.Length; i++) if (b[i] < 9 || (b[i] > 13 && b[i] < 32 && b[i] != 26 && b[i] != 27)) bad++;
    if (bad > b.Length / 2000) return null;
    return Enc(b).GetString(b);
  }
  public static Encoding Enc(byte[] b) {
    if (b.Length > 2 && b[0] == 0xFF && b[1] == 0xFE) return Encoding.Unicode;
    if (b.Length > 2 && b[0] == 0xFE && b[1] == 0xFF) return Encoding.BigEndianUnicode;
    int i = 0; bool multi = false;
    while (i < b.Length) {
      int c = b[i], n = c < 0x80 ? 0 : (c >= 0xC2 && c < 0xE0) ? 1 : (c >= 0xE0 && c < 0xF0) ? 2 : (c >= 0xF0 && c < 0xF5) ? 3 : -1;
      if (n < 0) return Encoding.GetEncoding(1256);
      if (i + n >= b.Length) break;
      for (int k = 1; k <= n; k++) if ((b[i + k] & 0xC0) != 0x80) return Encoding.GetEncoding(1256);
      if (n > 0) multi = true; i += n + 1;
    }
    return multi || true ? Encoding.UTF8 : Encoding.ASCII;
  }

  // المساحة: النسخة المفكوكة ممكن تبقى عشر أضعاف. الهارد مايتمليش، والرسالة تقول محتاجة كام
  static void Room(string dir, long need) {
    var d = new DriveInfo(Path.GetPathRoot(Path.GetFullPath(dir)));
    if (d.AvailableFreeSpace < need + (1L << 30)) throw new AgzaError("المساحة الفاضية على " + d.Name + " مش كفاية لفك النسخة" + (need > 0 ? ": محتاجة " + ((need >> 30) + 2) + " جيجا" : "") + ". فضّي مكان ودوس «جرّب تاني»");
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateHardLinkW(string link, string file, IntPtr none);
  // tar.exe بياخد اسم الملف بحروف لغة الجهاز: الاسم العربي بياخد اسم تاني إنجليزي لنفس الملف
  static string Plain(string f, string dir) {
    if (f.All(c => c < 128)) return f;
    string t = Path.Combine(dir, "n" + Guid.NewGuid().ToString("N")); if (!CreateHardLinkW(t, f, IntPtr.Zero)) File.Copy(f, t); return t;
  }
  // كذا نسخة من نفس النوع: الأحدث، ومن غير الملفات الصغيرة اللي مش نسخة كاملة (أقل من تلت الأكبر)
  static string Newest(List<string> l) {
    long big = l.Max(p => new FileInfo(p).Length);
    return l.Where(p => new FileInfo(p).Length >= big * 0.3).OrderByDescending(p => File.GetLastWriteTimeUtc(p)).ThenByDescending(p => new FileInfo(p).Length).First();
  }
  static Dictionary<string, object> Pick(Dictionary<string, object> r, string f, int of) { r["name"] = Path.GetFileName(f); r["of"] = of; r["date"] = File.GetLastWriteTime(f).ToString("yyyy-MM-dd HH:mm", System.Globalization.CultureInfo.InvariantCulture); return r; }

  static readonly string[] Good = { "mssql-bak", "mssql-mdf", "access", "access-new", "sqlite", "pgdump", "sqltext", "xlsx", "xls", "dbf", "csv" };

  public static Dictionary<string, object> Run(string path, string dir) {
    // هارد أو فلاشة كاملة: اللي في أولها بس، من غير ما ندوّر في فولدرات الويندوز
    if (Directory.Exists(path)) { string full = Path.GetFullPath(path); bool top = Path.GetPathRoot(full) == full; return Folder(top ? full : path, dir, 0, top); }
    if (!File.Exists(path)) throw new AgzaError("الملف مش موجود: " + path);
    return One(path, dir, 0, Path.GetFileName(path));
  }
  static Dictionary<string, object> One(string f, string dir, int depth, string shown) {
    string why, k = Kind(f, out why);
    if (k == "bad") return Json.Of("kind", "bad", "why", why, "name", shown);
    if (Good.Contains(k)) return Json.Of("kind", k, "path", f, "name", shown);
    if (depth > 4) return Json.Of("kind", "bad", "why", "ملف مضغوط جوه مضغوط كتير", "name", shown);
    string to = Path.Combine(dir, "x" + depth); Directory.CreateDirectory(to);
    App.Progress(0, "بيفك الضغط");
    if (k == "gz") {
      string name = Path.GetFileName(f); if (name.EndsWith(".gz", StringComparison.OrdinalIgnoreCase)) name = name.Substring(0, name.Length - 3); else name += ".out";
      string o = Path.Combine(to, name);
      try { using (var i = File.OpenRead(f)) using (var g = new GZipStream(i, CompressionMode.Decompress)) using (var w = File.Create(o)) { var b = new byte[1 << 20]; int n; long done = 0; while ((n = g.Read(b, 0, b.Length)) > 0) { if ((done >> 26) != ((done + n) >> 26)) Room(to, 0); w.Write(b, 0, n); done += n; } } }
      catch (InvalidDataException) { return Json.Of("kind", "bad", "why", "الملف المضغوط ناقص أو تالف", "name", shown); }
      File.SetLastWriteTimeUtc(o, File.GetLastWriteTimeUtc(f));
      if (IsTar(o)) { var t = App.Run("tar.exe", "-xf " + App.Q(Plain(o, dir)) + " -C " + App.Q(to)); File.Delete(o); return t.Code == 0 ? Folder(to, dir, depth + 1) : Json.Of("kind", "bad", "why", "الملف المضغوط ناقص أو تالف", "name", shown); }
      return One(o, dir, depth + 1, name);
    }
    if (k == "zip") {
      try {
        using (var z = ZipFile.OpenRead(f)) { Room(to, z.Entries.Sum(e => e.Length)); foreach (var e in z.Entries) {
          if (e.FullName.EndsWith("/")) continue;
          string p = Path.GetFullPath(Path.Combine(to, e.FullName.Replace('/', '\\')));
          if (!p.StartsWith(Path.GetFullPath(to) + "\\", StringComparison.OrdinalIgnoreCase)) continue;   // اسم بيخرج برّه الفولدر
          Directory.CreateDirectory(Path.GetDirectoryName(p)); e.ExtractToFile(p, true);
        } }
      } catch (InvalidDataException) { return Json.Of("kind", "bad", "why", "الملف المضغوط مقفول بكلمة سر، أو ناقص", "name", shown); }
      catch (NotSupportedException) { return Json.Of("kind", "bad", "why", "الملف المضغوط بطريقة مش معروفة", "name", shown); }
    } else {
      string a = Plain(f, dir), z7 = Path.Combine(App.Root, @"bin\7z\7z.exe"); long all = 0, one; bool seven = IsArc(f) && File.Exists(z7);
      if (seven) foreach (Match m in Regex.Matches(App.Run(z7, "l -slt -p- " + App.Q(a)).Out, @"^Size = (\d+)", RegexOptions.Multiline)) all += long.Parse(m.Groups[1].Value);
      else foreach (string l in App.Run("tar.exe", "-tvf " + App.Q(a)).Out.Split('\n')) { var c = Regex.Split(l.Trim(), @"\s+"); if (c.Length > 5 && long.TryParse(c[4], out one)) all += one; }
      Room(to, all);
      // 7z وrar: برنامج 7-Zip اللي جوه أجزا (tar بتاع ويندوز 10 مابيفتحش كل أنواعهم)
      var t = seven ? App.Run(z7, "x -y -bd -p- " + App.Q("-o" + to) + " " + App.Q(a)) : App.Run("tar.exe", "-xf " + App.Q(a) + " -C " + App.Q(to));
      if (t.Code != 0 && !(seven && t.Code == 1)) return Json.Of("kind", "bad", "why", "الملف المضغوط ده (rar / 7z) مافتحش: مقفول بكلمة سر أو ناقص. فكه الأول وهات اللي جواه", "name", shown);
    }
    return Folder(to, dir, depth + 1);
  }
  static bool IsArc(string f) { var b = new byte[6]; using (var s = File.OpenRead(f)) return s.Read(b, 0, 6) == 6 && ((b[0] == 0x37 && b[1] == 0x7A && b[2] == 0xBC && b[3] == 0xAF) || (b[0] == 0x52 && b[1] == 0x61 && b[2] == 0x72 && b[3] == 0x21)); }
  static bool IsTar(string f) {
    var b = new byte[262]; using (var s = File.OpenRead(f)) if (s.Read(b, 0, 262) < 262) return false;
    return Encoding.ASCII.GetString(b, 257, 5) == "ustar";
  }
  // فولدر: قاعدة واحدة جواه (الأحدث من الأقوى نوع)، ولو كله ملفات جداول (dbf / csv / إكسل) ياخدهم كلهم
  // فولدر مقفول على الويندوز بيتعدّى بدل ما يوقف الباقي
  public static IEnumerable<string> Walk(string d, bool top = false) {
    string[] f = { }, s = { }; try { f = Directory.GetFiles(d); if (!top) s = Directory.GetDirectories(d); } catch (UnauthorizedAccessException) { }
    foreach (string x in f) yield return x; foreach (string x in s) if ((File.GetAttributes(x) & FileAttributes.ReparsePoint) == 0) foreach (string y in Walk(x)) yield return y;
  }
  static Dictionary<string, object> Folder(string to, string dir, int depth, bool top = false) {
    try { Directory.GetFiles(to); } catch (UnauthorizedAccessException) { throw new AgzaError("الويندوز مش سامح لأجزا يقرا المكان ده: " + to + ". انسخ النسخة في فولدر تاني وجرّب"); }
    var files = Walk(to, top).Select(p => new FileInfo(p)).Where(p => p.Length > 0).OrderByDescending(p => p.Length).Take(400).ToList();
    if (files.Count == 0) return Json.Of("kind", "bad", "why", top ? "مفيش نسخة في أول الهارد ده: اكتب مكان الفولدر اللي فيه النسخة" : "المكان ده فاضي", "name", top ? to : Path.GetFileName(to));
    var kinds = new Dictionary<string, List<string>>(); string firstWhy = "";
    foreach (var f in files) {
      string why = "", k; try { k = Kind(f.FullName, out why); } catch (Exception e) { if (top && (e is IOException || e is UnauthorizedAccessException)) continue; throw; }      // ملفات الويندوز المقفولة في أول الهارد
      if (k == "mssql-mdf" && Regex.IsMatch(f.Name, @"^(master|model|msdb|tempdb|distmdl|mssqlsystemresource)", RegexOptions.IgnoreCase)) continue;      // قواعد SQL Server نفسه
      if (k == "bad" && firstWhy == "") firstWhy = why;
      if (!kinds.ContainsKey(k)) kinds[k] = new List<string>(); kinds[k].Add(f.FullName);
    }
    foreach (string k in new[] { "mssql-bak", "mssql-mdf", "access", "access-new", "sqlite", "pgdump", "sqltext" })
      if (kinds.ContainsKey(k)) {
        string f = Newest(kinds[k]); int of = kinds[k].Count;
        // جنبها نسخة مضغوطة أحدث منها (برنامج بيعمل النوعين في نفس الفولدر): تتاخد هي، لو جواها نسخة كاملة من نفس النوع
        var packed = new[] { "gz", "zip", "arc" }.Where(kinds.ContainsKey).SelectMany(x => kinds[x]).ToList();
        string z = packed.Count > 0 ? Newest(packed) : null;
        if (z != null && File.GetLastWriteTimeUtc(z) > File.GetLastWriteTimeUtc(f)) {
          var r = One(z, dir, depth + 1, Path.GetFileName(z)); object p;
          if ((string)r["kind"] == k && r.TryGetValue("path", out p) && new FileInfo((string)p).Length >= new FileInfo(f).Length * 0.3) return Pick(r, z, of + packed.Count);
        }
        return Pick(Json.Of("kind", k, "path", f), f, of);
      }
    foreach (string k in new[] { "gz", "zip", "arc" }) if (kinds.ContainsKey(k)) { string f = Newest(kinds[k]); var r = One(f, dir, depth + 1, Path.GetFileName(f)); return kinds[k].Count > 1 ? Pick(r, f, kinds[k].Count) : r; }
    if (kinds.ContainsKey("dbf") || kinds.ContainsKey("csv") || kinds.ContainsKey("xlsx") || kinds.ContainsKey("xls")) return top && kinds.Where(x => x.Key != "bad").Sum(x => x.Value.Count) == 1 ? One(kinds.First(x => x.Key != "bad").Value[0], dir, depth + 1, Path.GetFileName(kinds.First(x => x.Key != "bad").Value[0])) : top ? Json.Of("kind", "bad", "why", "مفيش نسخة في أول الهارد ده: اكتب مكان الفولدر اللي فيه النسخة", "name", to) : Json.Of("kind", "folder", "path", to, "name", Path.GetFileName(to));
    if (top) return Json.Of("kind", "bad", "why", "مفيش نسخة في أول الهارد ده: اكتب مكان الفولدر اللي فيه النسخة", "name", to);
    return Json.Of("kind", "bad", "why", firstWhy == "" ? "مالقيتش نسخة داتا جوه الملف" : firstWhy, "name", Path.GetFileName(files[0].Name));
  }
}
