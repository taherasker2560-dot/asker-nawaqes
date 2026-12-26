// إكسل xlsx من غير إكسل (ملف مضغوط جواه XML): كل ورقة = جدول. التواريخ المكتوبة كأرقام بتترجع تاريخ من شكل الخانة
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Xml;

public static class Xlsx {
  static ZipArchiveEntry E(ZipArchive z, string n) { return z.Entries.FirstOrDefault(e => e.FullName.Replace('\\', '/').Equals(n, StringComparison.OrdinalIgnoreCase)); }
  static XmlReader X(ZipArchiveEntry e) { return XmlReader.Create(e.Open(), new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, IgnoreWhitespace = false }); }
  public static void Read(string f, Sink s, string prefix) {
    using (var z = ZipFile.OpenRead(f)) {
      var str = new List<string>(); var e = E(z, "xl/sharedStrings.xml");
      if (e != null) using (var x = X(e)) {
        StringBuilder sb = null; bool rph = false;
        while (x.Read()) {
          if (x.NodeType == XmlNodeType.Element) { if (x.LocalName == "si") { sb = new StringBuilder(); if (x.IsEmptyElement) str.Add(""); } else if (x.LocalName == "rPh") rph = true; }
          else if (x.NodeType == XmlNodeType.EndElement) { if (x.LocalName == "si") str.Add(sb.ToString()); else if (x.LocalName == "rPh") rph = false; }
          else if ((x.NodeType == XmlNodeType.Text || x.NodeType == XmlNodeType.SignificantWhitespace || x.NodeType == XmlNodeType.Whitespace) && sb != null && !rph) sb.Append(x.Value);
        }
      }
      var dates = new HashSet<int>(); bool d1904 = false; e = E(z, "xl/styles.xml");
      if (e != null) using (var x = X(e)) {
        var fmt = new Dictionary<int, string>(); bool xfs = false; int i = 0;
        while (x.Read()) {
          if (x.NodeType == XmlNodeType.EndElement && x.LocalName == "cellXfs") xfs = false;
          if (x.NodeType != XmlNodeType.Element) continue;
          if (x.LocalName == "numFmt") fmt[int.Parse(x.GetAttribute("numFmtId"))] = x.GetAttribute("formatCode") ?? "";
          else if (x.LocalName == "cellXfs") xfs = true;
          else if (x.LocalName == "xf" && xfs) { int n; int.TryParse(x.GetAttribute("numFmtId") ?? "0", out n); if ((n >= 14 && n <= 17) || n == 22 || (fmt.ContainsKey(n) && IsDate(fmt[n]))) dates.Add(i); i++; }
        }
      }
      var rel = new Dictionary<string, string>(); e = E(z, "xl/_rels/workbook.xml.rels");
      if (e != null) using (var x = X(e)) while (x.Read()) if (x.NodeType == XmlNodeType.Element && x.LocalName == "Relationship") rel[x.GetAttribute("Id")] = x.GetAttribute("Target");
      var sheets = new List<string[]>();
      using (var x = X(E(z, "xl/workbook.xml"))) while (x.Read()) if (x.NodeType == XmlNodeType.Element) {
        if (x.LocalName == "workbookPr" && (x.GetAttribute("date1904") == "1" || x.GetAttribute("date1904") == "true")) d1904 = true;
        if (x.LocalName == "sheet") { string id = x.GetAttribute("id", "http://schemas.openxmlformats.org/officeDocument/2006/relationships") ?? x.GetAttribute("r:id"), t; if (id != null && rel.TryGetValue(id, out t)) sheets.Add(new[] { x.GetAttribute("name"), t.StartsWith("/") ? t.Substring(1) : "xl/" + t }); }
      }
      foreach (var sh in sheets) {
        e = E(z, sh[1]); if (e == null) continue;
        App.Progress(10, "بيقرا ورقة " + sh[0]);
        var g = new Grid(s, prefix + sh[0]);
        using (var x = X(e)) {
          List<string> row = null; int at = 0, style = 0; string type = "", val = null; bool inV = false;
          while (x.Read()) {
            if (x.NodeType == XmlNodeType.Element) {
              if (x.LocalName == "row") { row = new List<string>(); at = 0; }
              else if (x.LocalName == "c" && row != null) {
                string rf = x.GetAttribute("r"); if (rf != null) at = Col(rf); type = x.GetAttribute("t") ?? ""; int.TryParse(x.GetAttribute("s") ?? "0", out style); val = null;
                if (x.IsEmptyElement) at++;
              } else if (x.LocalName == "v" || x.LocalName == "t") inV = !x.IsEmptyElement;
            } else if (x.NodeType == XmlNodeType.EndElement) {
              if (x.LocalName == "v" || x.LocalName == "t") inV = false;
              else if (x.LocalName == "c" && row != null) {
                while (row.Count < at) row.Add(null);
                double n;
                if (type == "s") { int k; val = val != null && int.TryParse(val, out k) && k < str.Count ? str[k] : null; }
                else if (type == "e") val = null;
                else if (type == "" || type == "n") {
                  if (val != null && double.TryParse(val, NumberStyles.Any, CultureInfo.InvariantCulture, out n)) {
                    if (dates.Contains(style) && n > 0 && n < 2958465) { DateTime d = DateTime.FromOADate(n + (d1904 ? 1462 : 0)); val = Reader.Val(d.AddTicks(-(d.Ticks % TimeSpan.TicksPerSecond))); }
                    else val = Reader.Val(n);
                  }
                }
                row.Add(val); at++;
              } else if (x.LocalName == "row" && row != null) { if (row.Count > 0) g.Add(row); row = null; }
            } else if (inV && (x.NodeType == XmlNodeType.Text || x.NodeType == XmlNodeType.SignificantWhitespace || x.NodeType == XmlNodeType.CDATA)) val = (val ?? "") + x.Value;
          }
        }
        g.End();
      }
    }
  }
  static bool IsDate(string f) {
    var sb = new StringBuilder(); bool q = false, b = false;
    foreach (char c in f) { if (c == '"') q = !q; else if (c == '[') b = true; else if (c == ']') b = false; else if (!q && !b) sb.Append(char.ToLowerInvariant(c)); }
    string t = sb.ToString(); return t.IndexOf('y') >= 0 || t.IndexOf('d') >= 0 || (t.IndexOf('m') >= 0 && t.IndexOf('0') < 0 && t.IndexOf('#') < 0);
  }
  static int Col(string r) { int n = 0; foreach (char c in r) { if (c >= 'A' && c <= 'Z') n = n * 26 + (c - 'A' + 1); else break; } return n - 1; }
}
