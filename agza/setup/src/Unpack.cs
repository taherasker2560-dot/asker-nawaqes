// نوع النسخة من أول الملف نفسه (مش من اسمه)، وفك الضغط لحد ما نوصل لملف الداتا
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;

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

  static readonly string[] Good = { "mssql-bak", "mssql-mdf", "access", "access-new", "sqlite", "pgdump", "sqltext", "xlsx", "xls", "dbf", "csv" };

  public static Dictionary<string, object> Run(string path, string dir) {
    if (Directory.Exists(path)) return Folder(path, dir, 0);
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
      try { using (var i = File.OpenRead(f)) using (var g = new GZipStream(i, CompressionMode.Decompress)) using (var w = File.Create(o)) g.CopyTo(w, 1 << 20); }
      catch (InvalidDataException) { return Json.Of("kind", "bad", "why", "الملف المضغوط ناقص أو تالف", "name", shown); }
      if (IsTar(o)) { var t = App.Run("tar.exe", "-xf " + App.Q(o) + " -C " + App.Q(to)); File.Delete(o); if (t.Code == 0) return Folder(to, dir, depth + 1); }
      return One(o, dir, depth + 1, name);
    }
    if (k == "zip") {
      try {
        using (var z = ZipFile.OpenRead(f)) foreach (var e in z.Entries) {
          if (e.FullName.EndsWith("/")) continue;
          string p = Path.GetFullPath(Path.Combine(to, e.FullName.Replace('/', '\\')));
          if (!p.StartsWith(Path.GetFullPath(to) + "\\", StringComparison.OrdinalIgnoreCase)) continue;   // اسم بيخرج برّه الفولدر
          Directory.CreateDirectory(Path.GetDirectoryName(p)); e.ExtractToFile(p, true);
        }
      } catch (InvalidDataException) { return Json.Of("kind", "bad", "why", "الملف المضغوط مقفول بكلمة سر، أو ناقص", "name", shown); }
      catch (NotSupportedException) { return Json.Of("kind", "bad", "why", "الملف المضغوط بطريقة مش معروفة", "name", shown); }
    } else {
      var t = App.Run("tar.exe", "-xf " + App.Q(f) + " -C " + App.Q(to));      // 7z و rar: tar بتاع الويندوز
      if (t.Code != 0) return Json.Of("kind", "bad", "why", "الملف المضغوط ده (rar / 7z) مافتحش: مقفول بكلمة سر أو بطريقة الويندوز مابيفتحهاش. فكه الأول وهات اللي جواه", "name", shown);
    }
    return Folder(to, dir, depth + 1);
  }
  static bool IsTar(string f) {
    var b = new byte[262]; using (var s = File.OpenRead(f)) if (s.Read(b, 0, 262) < 262) return false;
    return Encoding.ASCII.GetString(b, 257, 5) == "ustar";
  }
  // فولدر: قاعدة واحدة جواه (الأكبر من الأقوى نوع)، ولو كله ملفات جداول (dbf / csv / إكسل) ياخدهم كلهم
  static Dictionary<string, object> Folder(string to, string dir, int depth) {
    var files = Directory.GetFiles(to, "*", SearchOption.AllDirectories).Select(p => new FileInfo(p)).Where(p => p.Length > 0).OrderByDescending(p => p.Length).Take(400).ToList();
    if (files.Count == 0) return Json.Of("kind", "bad", "why", "الملف المضغوط فاضي", "name", Path.GetFileName(to));
    var kinds = new Dictionary<string, List<string>>(); string firstWhy = "";
    foreach (var f in files) {
      string why, k = Kind(f.FullName, out why);
      if (k == "bad" && firstWhy == "") firstWhy = why;
      if (!kinds.ContainsKey(k)) kinds[k] = new List<string>(); kinds[k].Add(f.FullName);
    }
    foreach (string k in new[] { "mssql-bak", "mssql-mdf", "access", "access-new", "sqlite", "pgdump", "sqltext" })
      if (kinds.ContainsKey(k)) return Json.Of("kind", k, "path", kinds[k][0], "name", Path.GetFileName(kinds[k][0]));
    foreach (string k in new[] { "gz", "zip", "arc" }) if (kinds.ContainsKey(k)) return One(kinds[k][0], dir, depth + 1, Path.GetFileName(kinds[k][0]));
    if (kinds.ContainsKey("dbf") || kinds.ContainsKey("csv") || kinds.ContainsKey("xlsx") || kinds.ContainsKey("xls")) return Json.Of("kind", "folder", "path", to, "name", Path.GetFileName(to));
    return Json.Of("kind", "bad", "why", firstWhy == "" ? "مالقيتش نسخة داتا جوه الملف" : firstWhy, "name", Path.GetFileName(files[0].Name));
  }
}
