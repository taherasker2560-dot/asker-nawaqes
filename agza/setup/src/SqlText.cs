// نسخة مكتوبة أوامر SQL (MySQL dump، pg_dump، Generate Scripts بتاع SQL Server): بتتقرا كنص بس، ومابيتنفذش منها أي أمر.
// بياخد CREATE TABLE (أسماء الخانات) وINSERT وCOPY … FROM stdin، والباقي بيتعدّى.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

public class SqlText {
  readonly TextReader r; readonly Sink s; readonly Dictionary<string, List<string>> made = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
  int c; bool lineStart = true, slash = false;          // slash: MySQL بيستعمل \' جوه النص
  public SqlText(TextReader reader, Sink sink) { r = reader; s = sink; c = r.Read(); }
  void Next() { lineStart = c == '\n' || (lineStart && (c == ' ' || c == '\t' || c == '\r')); c = r.Read(); }

  void Ws() {
    while (c >= 0) {
      if (char.IsWhiteSpace((char)c)) { Next(); continue; }
      if (c == '-' && r.Peek() == '-') { var sb = new StringBuilder(); while (c >= 0 && c != '\n') { if (sb.Length < 200) sb.Append((char)c); Next(); } if (sb.ToString().IndexOf("MySQL", StringComparison.OrdinalIgnoreCase) >= 0 || sb.ToString().IndexOf("MariaDB", StringComparison.OrdinalIgnoreCase) >= 0) slash = true; continue; }
      if (c == '#' && slash) { while (c >= 0 && c != '\n') Next(); continue; }
      if (c == '/' && r.Peek() == '*') { Next(); Next(); if (c == '!') slash = true; int p = 0; while (c >= 0 && !(p == '*' && c == '/')) { p = c; Next(); } Next(); continue; }
      return;
    }
  }
  static bool W(int x) { return x >= 0 && (char.IsLetterOrDigit((char)x) || x == '_' || x == '$' || x == '@' || x == '#'); }
  string Word() { var sb = new StringBuilder(); while (W(c)) { sb.Append((char)c); Next(); } return sb.ToString(); }
  string Name() {              // schema.table أو [schema].[table] أو `table` أو "table": آخر جزء
    string last = "";
    while (true) {
      Ws();
      if (c == '[' || c == '`' || c == '"') {
        int q = c == '[' ? ']' : c; var sb = new StringBuilder(); Next();
        while (c >= 0) { if (c == q) { if (r.Peek() == q) { sb.Append((char)q); Next(); Next(); continue; } break; } sb.Append((char)c); Next(); }
        Next(); last = sb.ToString(); if (q == '`') slash = true;
      } else last = Word();
      Ws(); if (c != '.') return last; Next();
    }
  }
  string Text(bool esc) {        // c = '
    var sb = new StringBuilder(); Next();
    while (c >= 0) {
      if (c == '\\' && (slash || esc)) {
        Next(); switch (c) { case 'n': sb.Append('\n'); break; case 't': sb.Append('\t'); break; case 'r': break; case '0': break; case 'Z': break; default: if (c >= 0) sb.Append((char)c); break; } Next(); continue;
      }
      if (c == '\'') { if (r.Peek() == '\'') { sb.Append('\''); Next(); Next(); continue; } Next(); return sb.ToString(); }
      sb.Append((char)c); Next();
    }
    return sb.ToString();
  }
  void Parens() {                 // c = '(' لحد قفلتها
    int d = 0; do { if (c == '\'') { Text(false); continue; } if (c == '(') d++; else if (c == ')') d--; Next(); } while (c >= 0 && d > 0);
  }
  static string Hex(string h, string type) {
    try {
      var b = Enumerable.Range(0, h.Length / 2).Select(i => Convert.ToByte(h.Substring(i * 2, 2), 16)).ToArray(); type = type.ToLowerInvariant();
      if (type.StartsWith("datetime") && b.Length == 8) { int d = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]; long t = ((long)b[4] << 24) | ((long)b[5] << 16) | ((long)b[6] << 8) | b[7]; return Reader.Val(new DateTime(1900, 1, 1).AddDays(d).AddSeconds(Math.Floor(t / 300.0))); }
      if (type.StartsWith("smalldatetime") && b.Length == 4) return Reader.Val(new DateTime(1900, 1, 1).AddDays((b[0] << 8) | b[1]).AddMinutes((b[2] << 8) | b[3]));
      if (type == "date" && b.Length == 3) return Reader.Val(new DateTime(1, 1, 1).AddDays(b[0] | (b[1] << 8) | (b[2] << 16)));
    } catch { }
    return null;
  }
  string Value() {
    Ws(); string v = null;
    if (c == '\'') v = Text(false);
    else if (c == '"' && slash) { var sb = new StringBuilder(); Next(); while (c >= 0 && c != '"') { if (c == '\\') Next(); if (c >= 0) sb.Append((char)c); Next(); } Next(); v = sb.ToString(); }
    else if (c == '(') { Next(); v = Value(); Ws(); if (c == ')') Next(); }
    else if (c == '-' || c == '+' || c == '.' || (c >= '0' && c <= '9')) {
      var sb = new StringBuilder(); if (c == '+') Next();
      while (c >= 0 && (W(c) || c == '.' || c == '-' || c == '+')) { if ((c == '-' || c == '+') && sb.Length > 0 && char.ToLowerInvariant(sb[sb.Length - 1]) != 'e') break; sb.Append((char)c); Next(); }
      v = sb.ToString();
      if (v.StartsWith("0x", StringComparison.OrdinalIgnoreCase)) hex = v.Substring(2); 
      double d; if (v.IndexOf('e') > 0 || v.IndexOf('E') > 0) if (hex == null && double.TryParse(v, NumberStyles.Any, CultureInfo.InvariantCulture, out d)) v = Reader.Val(d);
      if (hex != null) v = null;
    } else if (W(c)) {
      string w = Word().ToUpperInvariant();
      if (c == '\'' ) { v = Text(w == "E"); if (w == "X" || w == "B") v = null; }                  // N'…' / E'…' / _utf8'…'
      else if (w == "NULL" || w == "DEFAULT") v = null;
      else if (w == "TRUE") v = "1"; else if (w == "FALSE") v = "0";
      else {
        Ws();
        if (c == '(' && (w == "CAST" || w == "TRY_CAST")) {
          Next(); hex = null; v = Value(); Ws(); string a = Word(), ty = Word1(); if (hex != null) { v = Hex(hex, ty); hex = null; } while (c >= 0 && c != ')') { if (c == '(') Parens(); else Next(); } Next();
          if (a == "") { }
        } else if (c == '(' && (w == "CONVERT" || w == "TRY_CONVERT")) {
          Next(); string ty = Word1(); Ws(); if (c == '(') Parens(); Ws(); if (c == ',') Next(); hex = null; v = Value(); if (hex != null) { v = Hex(hex, ty); hex = null; } while (c >= 0 && c != ')') { if (c == '(') Parens(); else Next(); } Next();
        } else if (c == '(') Parens();
      }
    }
    // أي حاجة بعد القيمة (::type، COLLATE …) لحد الفاصلة أو القفلة
    while (c >= 0) { Ws(); if (c == ',' || c == ')' || c < 0 || IsAs()) break; if (c == '(') Parens(); else if (c == '\'') Text(false); else if (W(c)) Word(); else Next(); }
    return v;
  }
  string hex;
  bool IsAs() { return inCast && (c == 'A' || c == 'a'); }
  bool inCast { get { return (c == 'A' || c == 'a') && (r.Peek() == 'S' || r.Peek() == 's'); } }
  string Word1() { Ws(); if (c == '[') return Name(); return Word(); }

  void Skip() {                   // باقي الأمر: لحد ; أو سطر جديد أوله GO / INSERT / CREATE / COPY
    while (c >= 0) {
      Ws(); if (c < 0) return;
      if (c == ';') { Next(); return; }
      if (c == '\'') { Text(false); continue; }
      if (c == '$' && (r.Peek() == '$')) { Next(); Next(); while (c >= 0 && !(c == '$' && r.Peek() == '$')) Next(); Next(); Next(); continue; }
      if (c == '[' || c == '`') { Name(); continue; }
      if (c == '"') { Next(); while (c >= 0 && c != '"') Next(); Next(); continue; }
      if (W(c)) {
        bool first = lineStart; string w = Word().ToUpperInvariant();
        if (first && (w == "GO" || w == "INSERT" || w == "CREATE" || w == "COPY")) { pending = w; return; }
        continue;
      }
      Next();
    }
  }
  string pending;
  public void Run() {
    while (true) {
      string w = pending; pending = null;
      if (w == null) { Ws(); if (c < 0) return; if (!W(c)) { if (c == '\'') Text(false); else if (c == '[' || c == '`') Name(); else if (c == '\\') { while (c >= 0 && c != '\n') Next(); } else Next(); continue; } w = Word().ToUpperInvariant(); }
      if (w == "GO") continue;
      if (w == "CREATE") Create(); else if (w == "INSERT" || w == "REPLACE") Insert(); else if (w == "COPY") Copy(); else Skip();
    }
  }
  static readonly HashSet<string> NotCol = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "CONSTRAINT", "PRIMARY", "UNIQUE", "KEY", "INDEX", "FOREIGN", "CHECK", "FULLTEXT", "SPATIAL", "PERIOD", "EXCLUDE", "LIKE" };
  void Create() {
    Ws(); string w = Word().ToUpperInvariant();
    while (w == "TEMPORARY" || w == "UNLOGGED" || w == "GLOBAL" || w == "LOCAL") { Ws(); w = Word().ToUpperInvariant(); }
    if (w != "TABLE") { Skip(); return; }
    Ws(); int save = c; string n;
    if (W(c)) { string x = Word(); if (x.ToUpperInvariant() == "IF") { Ws(); Word(); Ws(); Word(); n = Name(); } else { Ws(); if (c == '.') { Next(); n = Name(); } else n = x; } } else n = Name();
    Ws(); if (c != '(') { Skip(); return; } Next();
    var cols = new List<string>();
    while (c >= 0) {
      Ws(); if (c == ')') { Next(); break; }
      bool quoted = c == '[' || c == '`' || c == '"'; string col = quoted ? Name() : Word();
      if (col != "" && (quoted || !NotCol.Contains(col))) cols.Add(col);
      int d = 0; while (c >= 0) { if (c == '\'') { Text(false); continue; } if (c == '(') d++; else if (c == ')') { if (d == 0) break; d--; } else if (c == ',' && d == 0) { Next(); break; } Next(); }
    }
    made[n] = cols; Skip();
  }
  void Insert() {
    Ws(); string n;
    if (W(c)) {
      string x = Word(); string u = x.ToUpperInvariant();
      while (u == "IGNORE" || u == "INTO" || u == "LOW_PRIORITY" || u == "DELAYED") { Ws(); if (!W(c)) { u = ""; x = null; break; } x = Word(); u = x.ToUpperInvariant(); }
      if (x == null) n = Name(); else { Ws(); if (c == '.') { Next(); n = Name(); } else n = x; }
    } else n = Name();
    Ws(); List<string> cols = null;
    if (c == '(') { Next(); cols = new List<string>(); while (c >= 0) { Ws(); if (c == ')') { Next(); break; } if (c == ',') { Next(); continue; } cols.Add(Name()); if (cols[cols.Count - 1] == "") Next(); } }
    Ws(); string v = Word().ToUpperInvariant();
    if (v != "VALUES" && v != "VALUE") { Skip(); return; }
    Tab t = null;
    while (true) {
      Ws(); if (c != '(') break; Next();
      var row = new List<string>();
      while (c >= 0) { hex = null; row.Add(Value()); hex = null; Ws(); if (c == ',') { Next(); continue; } if (c == ')') { Next(); break; } if (c < 0) break; Next(); }
      if (t == null) {
        List<string> m; if (cols == null && !made.TryGetValue(n, out m)) cols = row.Select((x, i) => "عمود " + (i + 1)).ToList(); else if (cols == null) cols = made[n];
        t = s.Begin(n, made.ContainsKey(n) && made[n].Count >= cols.Count ? made[n] : cols);
      }
      if (t.Cols.Count != cols.Count || !t.Cols.SequenceEqual(cols, StringComparer.OrdinalIgnoreCase)) {   // ترتيب تاني أو خانات أقل من الجدول
        var o = new string[t.Cols.Count]; for (int i = 0; i < cols.Count && i < row.Count; i++) { int k = t.Cols.FindIndex(q => q.Equals(cols[i], StringComparison.OrdinalIgnoreCase)); if (k >= 0) o[k] = row[i]; } row = o.ToList();
      }
      s.Row(t, row);
      Ws(); if (c != ',') break; Next();
    }
    if (c == ';') Next();
  }
  void Copy() {
    string n = Name(); Ws(); var cols = new List<string>();
    if (c == '(') { Next(); while (c >= 0) { Ws(); if (c == ')') { Next(); break; } if (c == ',') { Next(); continue; } cols.Add(Name()); if (cols[cols.Count - 1] == "") Next(); } }
    Ws(); if (Word().ToUpperInvariant() != "FROM") { Skip(); return; }
    Ws(); if (Word().ToUpperInvariant() != "STDIN") { Skip(); return; }
    while (c >= 0 && c != '\n') Next();
    List<string> m; if (cols.Count == 0 && made.TryGetValue(n, out m)) cols = m;
    Tab t = null; string l;
    while ((l = r.ReadLine()) != null) {
      if (l == "\\.") break;
      var v = l.Split('\t').Select(Un).ToList();
      if (t == null) t = s.Begin(n, cols.Count > 0 ? cols : v.Select((x, i) => "عمود " + (i + 1)).ToList());
      s.Row(t, v);
    }
    c = '\n'; lineStart = true; Next();
  }
  static string Un(string v) {
    if (v == "\\N") return null; if (v.IndexOf('\\') < 0) return v;
    var sb = new StringBuilder(); for (int i = 0; i < v.Length; i++) { if (v[i] != '\\' || i + 1 >= v.Length) { sb.Append(v[i]); continue; } char x = v[++i]; sb.Append(x == 'n' ? '\n' : x == 't' ? '\t' : x == 'r' ? ' ' : x); } return sb.ToString();
  }
}
