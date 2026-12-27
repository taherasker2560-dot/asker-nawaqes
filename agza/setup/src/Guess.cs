// «ده الاسم، ده السعر، ده الرصيد…»: اقتراح من أسماء الجداول والخانات ومن شكل اللي مكتوب جواها. صاحب الصيدلية بيأكد أو يغيّر.
// خانة = "رقم الجدول.رقم الخانة". لو الخانة في جدول غير جدول الأصناف، الربط بيتعرف من الأكواد المشتركة (Links).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

public static class Txt {
  public static string Digits(string s) {
    if (s == null) return null;
    var sb = new StringBuilder(s.Length);
    foreach (char c in s) { if (c >= '\u0660' && c <= '\u0669') sb.Append((char)('0' + c - '\u0660')); else if (c >= '\u06F0' && c <= '\u06F9') sb.Append((char)('0' + c - '\u06F0')); else if (c == '\u066B') sb.Append('.'); else if (c == '\u066C') sb.Append(','); else sb.Append(c); }
    return sb.ToString();
  }
  static readonly Regex Money = new Regex(@"(ج\.?\s?م\.?|جنيه|le|egp|l\.e\.?)", RegexOptions.IgnoreCase);
  public static bool Num(string s, out decimal v) {
    v = 0; if (string.IsNullOrWhiteSpace(s)) return false;
    s = Digits(s).Trim(); bool neg = false;
    if (s.Length > 2 && s[0] == '(' && s[s.Length - 1] == ')') { neg = true; s = s.Substring(1, s.Length - 2); }
    if (s.Length > 1 && s[s.Length - 1] == '-') { neg = true; s = s.Substring(0, s.Length - 1); }
    if (s.Any(char.IsLetter)) s = Money.Replace(s, "");
    s = s.Replace(" ", "").Replace("\u00A0", "");
    int dot = s.LastIndexOf('.'), com = s.LastIndexOf(',');
    if (com >= 0 && dot < 0) { if (s.IndexOf(',') == com && s.Length - com - 1 != 3) s = s.Replace(',', '.'); else s = s.Replace(",", ""); }
    else if (com > dot) s = s.Replace(".", "").Replace(',', '.'); else s = s.Replace(",", "");
    if (!decimal.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v)) return false;
    if (neg) v = -v; return true;
  }
  // تاريخ: سنة أول، أو يوم/شهر/سنة (mdy = شهر الأول)، أو شهر/سنة (آخر الشهر). برّه 2000 – 2060 = مش تاريخ صلاحية
  static readonly Regex D1 = new Regex(@"^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[ T].*)?$"), D2 = new Regex(@"^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?:[ T].*)?$"),
    D3 = new Regex(@"^(\d{1,2})[-/. ](\d{4}|\d{2})$"), D4 = new Regex(@"^(20\d{2})(\d{2})(\d{2})$"), D5 = new Regex(@"^(\d{1,2})[-/ ]([A-Za-z]{3})[a-z]*[-/ ](\d{4}|\d{2})(?:[ T].*)?$"), D6 = new Regex(@"^([A-Za-z]{3})[a-z]*[-/ ](\d{4}|\d{2})$");
  static readonly string[] Mon = { "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec" };
  public static bool Date(string s, bool mdy, out DateTime d) {
    d = default(DateTime); if (string.IsNullOrWhiteSpace(s)) return false;
    s = Digits(s).Trim(); int y, m, day = 0; Match x;
    if ((x = D1.Match(s)).Success) { y = I(x, 1); m = I(x, 2); day = x.Groups[3].Success ? I(x, 3) : 0; }
    else if ((x = D4.Match(s)).Success) { y = I(x, 1); m = I(x, 2); day = I(x, 3); }
    else if ((x = D2.Match(s)).Success) { int a = I(x, 1), b = I(x, 2); y = I(x, 3); if (mdy ? b <= 31 && a <= 12 : b > 12 && a <= 12) { m = a; day = b; } else { m = b; day = a; } }
    else if ((x = D3.Match(s)).Success) { m = I(x, 1); y = I(x, 2); }
    else if ((x = D5.Match(s)).Success) { day = I(x, 1); m = Array.IndexOf(Mon, x.Groups[2].Value.ToLowerInvariant()) + 1; y = I(x, 3); }
    else if ((x = D6.Match(s)).Success) { m = Array.IndexOf(Mon, x.Groups[1].Value.ToLowerInvariant()) + 1; y = I(x, 2); }
    else return false;
    if (y < 100) y += 2000;
    if (y < 2000 || y > 2060 || m < 1 || m > 12) return false;
    int last = DateTime.DaysInMonth(y, m); if (day == 0) day = last; if (day > last) return false;
    d = new DateTime(y, m, day); return true;
  }
  static int I(Match m, int g) { return int.Parse(m.Groups[g].Value, CultureInfo.InvariantCulture); }
  // الشهر الأول ولا اليوم الأول؟ من خانة فيها تواريخ كاملة
  public static bool Mdy(IEnumerable<string> v) {
    // كل التواريخ أول الشهر (صلاحية بالشهر): الخانة اللي كلها 1 هي اليوم، فلو هي التانية يبقى الشهر الأول
    int a = 0, b = 0, day2 = 0, other1 = 0, n = 0; foreach (string s in v) { if (s == null) continue; var x = D2.Match(Digits(s).Trim()); if (!x.Success) continue; n++; if (I(x, 1) > 12) a++; if (I(x, 2) > 12) b++; if (I(x, 2) == 1) day2++; if (I(x, 1) != 1) other1++; }
    return b > a || a == 0 && b == 0 && n > 0 && day2 == n && other1 > 0;
  }
  static string Ar(string s) {
    var sb = new StringBuilder();
    foreach (char c in s) { if (c >= '\u064B' && c <= '\u0652' || c == '\u0640') continue; sb.Append(c == 'أ' || c == 'إ' || c == 'آ' ? 'ا' : c == 'ة' ? 'ه' : c == 'ى' ? 'ي' : c); }
    return sb.ToString();
  }
  public static string Norm(string s) {        // «PublicPrice_1» = «public price 1»
    s = Regex.Replace(s ?? "", @"(\p{Ll})(\p{Lu})", "$1 $2"); s = Regex.Replace(s, @"(\p{Lu})(\p{Lu}\p{Ll})", "$1 $2");
    s = Regex.Replace(Ar(s).ToLowerInvariant(), @"[^\p{L}\p{Nd}]+", " ").Trim();
    return s;
  }
  public static string NameKey(string s) { return Regex.Replace(Ar(Digits(s ?? "")).ToLowerInvariant(), @"\s+", " ").Trim(); }
}

public class GCol { public int Tab, No; public string Name, Norm; public double Fill, Num, Int, Neg, Zero, Mean, Distinct, Date, Letters, Arabic, Barcode, Phone, Len; public List<string> Sample = new List<string>(); }
public class GTab { public int Id; public string Name, Norm; public long N; public List<GCol> Cols = new List<GCol>(); }

public static class Guess {
  static readonly Dictionary<string, string[]> H = new Dictionary<string, string[]> {
    // الأقوى الأول
    { "name", new[] { "item name", "product name", "drug name", "medicine name", "item name en", "name en", "en name", "english name", "trade name", "item name english", "اسم الصنف", "اسم المنتج", "اسم الدواء", "اسم الصنف انجليزي", "الاسم الانجليزي", "الصنف", "name", "المنتج", "الدواء", "item desc", "item description", "description", "item", "product", "البيان", "الاسم", "اسم", "title" } },
    { "name_ar", new[] { "item name ar", "name ar", "arabic name", "ar name", "name arabic", "item name arabic", "arabic", "الاسم العربي", "الاسم بالعربي", "اسم الصنف عربي", "اسم الصنف بالعربي", "الاسم عربي", "name 2" } },
    { "price", new[] { "public price", "selling price", "sell price", "sale price", "sales price", "retail price", "consumer price", "customer price", "cust price", "سعر الجمهور", "سعر البيع", "سعر المستهلك", "سعر بيع", "سعر البيع للجمهور", "price 1", "price", "unit price", "السعر", "سعر", "pub price", "sprice", "s price", "price public" } },
    { "cost", new[] { "cost price", "purchase price", "buy price", "buying price", "last cost", "average cost", "avg cost", "unit cost", "item cost", "cost", "سعر التكلفه", "التكلفه", "تكلفه", "سعر الشراء", "سعر الشرا", "سعر شراء", "pprice", "p price", "net cost", "purchasing price", "متوسط التكلفه" } },
    { "qty", new[] { "current stock", "current qty", "current quantity", "stock qty", "on hand", "qty on hand", "quantity on hand", "stock quantity", "store qty", "available", "quantity", "qty", "balance", "stock", "الرصيد الحالي", "رصيد المخزن", "الرصيد", "رصيد", "الكميه", "كميه", "المخزون", "الكميه المتاحه", "الكميه الحاليه", "رصيد الصنف", "amount", "count" } },
    { "expiry", new[] { "expiry date", "expire date", "expiration date", "exp date", "expiry", "expire", "expiration", "exp", "تاريخ الصلاحيه", "الصلاحيه", "صلاحيه", "تاريخ الانتهاء", "تاريخ انتهاء الصلاحيه", "انتهاء الصلاحيه", "انتهاء" } },
    { "barcode", new[] { "barcode", "bar code", "international code", "international barcode", "int code", "gtin", "ean", "upc", "الباركود", "باركود", "الكود الدولي", "الباركود الدولي", "كود دولي", "barcode 1" } },
    { "code", new[] { "item id", "item code", "item no", "product id", "product code", "drug id", "drug code", "id", "code", "كود الصنف", "رقم الصنف", "الكود", "كود", "serial", "no", "number", "رقم", "م", "pk" } },
    { "pack", new[] { "units per pack", "pack units", "unit per pack", "units in pack", "small units", "strips", "strips count", "no of strips", "unit count", "pack size", "parts", "عدد الوحدات", "عدد الشرايط", "عدد الشرائط", "الوحدات بالعبوه", "وحدات العبوه", "عدد الوحدات بالعبوه", "التجزئه", "medium unit", "conversion", "factor" } },
    { "maker", new[] { "manufacturer", "manufacturer name", "company name", "company", "producer", "الشركه المنتجه", "اسم الشركه", "الشركه", "المصنع" } },
    { "category", new[] { "category", "category name", "group name", "item group", "group", "item type", "المجموعه", "التصنيف", "تصنيف", "النوع", "الفئه", "القسم" } },
    { "active", new[] { "is active", "active", "enabled", "فعال", "نشط", "is deleted", "deleted", "inactive", "is inactive", "disabled", "stopped", "is stopped", "موقوف", "محذوف", "ملغي" } },
    { "phone", new[] { "mobile", "mobile no", "mobile number", "phone", "phone no", "phone number", "phone 1", "mobile 1", "tel", "telephone", "tel 1", "رقم الموبايل", "الموبايل", "موبايل", "المحمول", "التليفون", "تليفون", "الهاتف", "هاتف", "رقم التليفون" } },
    { "balance", new[] { "current balance", "account balance", "balance", "debt", "due", "remaining", "current credit", "total debt", "الرصيد الحالي", "الرصيد", "رصيد", "المديونيه", "مديونيه", "المستحق", "عليه", "الباقي", "الحساب", "credit", "debit" } },
    { "address", new[] { "address", "العنوان", "عنوان", "street" } },
    { "pname", new[] { "customer name", "client name", "supplier name", "vendor name", "company name", "full name", "اسم العميل", "اسم المورد", "اسم الشركه", "name", "arabic name", "name ar", "الاسم", "اسم", "العميل", "المورد", "customer", "supplier", "vendor", "client", "company" } },
    { "pcode", new[] { "customer id", "client id", "supplier id", "vendor id", "customer code", "supplier code", "vendor code", "id", "code", "كود العميل", "كود المورد", "رقم العميل", "الكود", "كود", "no", "رقم", "م" } },
  };
  static readonly string[] ItemT = { "items", "item", "products", "product", "drugs", "drug", "medicines", "medicine", "materials", "الاصناف", "اصناف", "صنف", "الادويه", "ادويه", "المنتجات", "منتجات" },
    StockT = { "stock", "stocks", "inventory", "batch", "batches", "expiry", "expiries", "store", "stores", "quantity", "quantities", "balance", "balances", "الرصيد", "رصيد", "ارصده", "المخزون", "مخزون", "المخزن", "مخزن", "تشغيلات", "صلاحيات" },
    CustT = { "customers", "customer", "clients", "client", "debtors", "patients", "العملاء", "عملاء", "عميل", "زباين" },
    SuppT = { "suppliers", "supplier", "vendors", "vendor", "الموردين", "موردين", "مورد", "companies", "company", "الشركات", "شركات", "warehouses" },
    MoveT = { "sales", "sale", "invoice", "invoices", "order", "orders", "detail", "details", "line", "lines", "trans", "transaction", "transactions", "move", "moves", "movement", "history", "log", "logs", "return", "returns", "temp", "tmp", "old", "backup", "bak", "deleted", "audit", "purchase", "purchases", "ticket", "tickets", "receipt", "receipts", "payment", "payments", "journal", "entries", "changes", "change", "offers", "offer", "bill", "bills", "المبيعات", "مبيعات", "فواتير", "فاتوره", "المشتريات", "مشتريات", "حركه", "حركات", "مرتجع", "مرتجعات", "سندات", "تفاصيل", "users", "user", "report", "reports", "settings" };

  static double Head(string field, string norm) {
    string[] p = H[field]; string pad = " " + norm + " ", tight = norm.Replace(" ", "");
    for (int i = 0; i < p.Length; i++) if (norm == p[i] || tight == p[i].Replace(" ", "")) return 10 - 3.0 * i / p.Length;
    double best = 0;
    if ((field == "code" || field == "pcode") && Regex.IsMatch(norm, " (id|code|no|كود|رقم)$|^(كود|رقم) ")) best = 7.5;      // MedID، CustCode
    for (int i = 0; i < p.Length; i++) if (p[i].Length >= 3 && pad.Contains(" " + p[i] + " ")) best = Math.Max(best, 6 - 3.0 * i / p.Length - Math.Min(2, 0.5 * (norm.Split(' ').Length - p[i].Split(' ').Length)));
    return best;
  }
  static double Words(string norm, string[] w) { var t = norm.Split(' '); int k = t.Count(x => w.Contains(x)); string tight = norm.Replace(" ", ""); if (k == 0 && w.Any(x => x.Length >= 4 && (tight == x || tight == "tbl" + x || tight == "tb" + x))) k = 1; return k == 0 ? 0 : t.Length == 1 || k == t.Length ? 6 : 4; }

  static double Value(string f, GCol c) {
    switch (f) {
      case "name": case "pname": return c.Letters < 0.6 ? -20 : (c.Len >= 4 ? 2 : -3) + (c.Distinct >= 0.6 ? 3 : c.Distinct < 0.2 ? -8 : 0);
      case "name_ar": return c.Letters < 0.5 || c.Arabic < 0.4 ? -20 : 2;
      case "price": return c.Num < 0.8 || c.Neg > 0.02 || c.Mean <= 0 ? -20 : 2;
      case "cost": return c.Num < 0.8 || c.Neg > 0.05 ? -20 : c.Mean > 0 ? 2 : -4;
      case "qty": return c.Num < 0.8 || c.Barcode > 0.3 ? -20 : c.Zero > 0.999 ? -5 : 1;
      case "expiry": return c.Date < 0.5 ? -20 : 3;
      case "barcode": return c.Barcode < 0.05 ? -20 : c.Barcode > 0.4 ? 5 : 2;
      case "code": case "pcode": return c.Fill < 0.999 || c.Distinct < 0.999 || c.Date > 0.5 || c.Len > 40 ? -20 : 2 + (c.No == 1 ? 1 : 0);
      case "pack": return c.Int < 0.9 || c.Mean < 1 || c.Mean > 60 ? -20 : 1;
      case "maker": case "category": return c.Letters < 0.6 || c.Distinct > 0.6 ? -20 : 1;
      case "active": return c.Int < 0.95 || c.Mean > 1 ? -20 : 1;
      case "phone": return c.Phone < 0.3 ? -20 : 3;
      case "balance": return c.Num < 0.8 || c.Phone > 0.3 ? -20 : c.Zero > 0.999 ? -5 : 1;
      case "address": return c.Letters < 0.4 ? -20 : 1;
    }
    return 0;
  }
  static GCol Best(string f, GTab t, HashSet<int> used, double min, out double score, out bool sure) {
    GCol best = null; score = 0; double second = 0;
    foreach (var c in t.Cols) {
      if (used.Contains(c.No)) continue;
      double h = Head(f, c.Norm), v = Value(f, c); if (v < -10) continue;
      if (h == 0) { if (f == "barcode" && c.Barcode > 0.6) h = 4; else if (f == "expiry" && c.Date > 0.95 && t.Cols.Count(x => x.Date > 0.95) == 1) h = 2; else if (f == "name" && c.Letters > 0.9 && c.Distinct > 0.8 && c.Len > 6) h = 1; else continue; }
      double s = h + v; if (s > score) { second = score; score = s; best = c; } else if (s > second) second = s;
    }
    if (score < min) { best = null; }
    sure = best != null && score >= 7 && score - second >= 0.6;
    return best;
  }
  static string Ref(GCol c) { return c.Tab + "." + c.No; }

  public static List<GTab> Load(string db) {
    var tabs = App.Rows(db, "select id, name, n from imp_raw.tabs order by id").Select(r => new GTab { Id = int.Parse(r[0]), Name = r[1], Norm = Txt.Norm(r[1]), N = long.Parse(r[2]) }).ToList();
    var by = tabs.ToDictionary(t => t.Id);
    foreach (var r in App.Rows(db, "select tab, no, name from imp_raw.cols order by tab, no")) { var t = by[int.Parse(r[0])]; t.Cols.Add(new GCol { Tab = t.Id, No = int.Parse(r[1]), Name = r[2], Norm = Txt.Norm(r[2]) }); }
    return tabs;
  }
  static readonly Regex Bc = new Regex(@"^\d{8,14}$"), Ph = new Regex(@"^(\+|00)?[0-9][0-9 \-]{7,15}$");
  public static void Measure(string db, GTab t) { if (t.Cols.All(c => c.Fill == 0)) Stats(db, t); }
  static void Stats(string db, GTab t) {
    string cols = string.Join(",", t.Cols.Select(c => "c" + c.No));
    var rows = App.Rows(db, "select " + cols + " from imp_raw.t" + t.Id + (t.N > 3000 ? " tablesample bernoulli(" + Math.Max(0.05, 200000.0 / t.N).ToString("0.####", CultureInfo.InvariantCulture) + ") limit 2000" : ""));
    for (int k = 0; k < t.Cols.Count; k++) {
      var c = t.Cols[k]; int n = 0, num = 0, intg = 0, neg = 0, zero = 0, dt = 0, let = 0, ar = 0, bc = 0, ph = 0; double sum = 0, len = 0; var set = new HashSet<string>();
      foreach (var r in rows) {
        string v = r[k]; if (string.IsNullOrEmpty(v)) continue; n++; len += v.Length; if (set.Add(v) && c.Sample.Count < 4 && v.Trim() != "0") c.Sample.Add(v.Length > 60 ? v.Substring(0, 60) : v);
        decimal d; DateTime e; string g = Txt.Digits(v);
        if (Txt.Num(v, out d)) { num++; if (d < 0) neg++; if (d == 0) zero++; if (d == Math.Floor(d)) intg++; sum += (double)Math.Min(Math.Max(d, -1e12m), 1e12m); }
        if (Txt.Date(v, false, out e) || Txt.Date(v, true, out e)) dt++;
        if (v.Any(char.IsLetter)) { let++; if (v.Any(x => x >= '\u0621' && x <= '\u064A')) ar++; }
        if (Bc.IsMatch(g)) bc++; if (Ph.IsMatch(g) && (g.StartsWith("0") || g.StartsWith("+") || g.StartsWith("20") || g.StartsWith("1") && g.Length == 10)) ph++;
      }
      c.Fill = rows.Count == 0 ? 0 : n / (double)rows.Count; double m = Math.Max(1, n);
      c.Num = num / m; c.Int = intg / m; c.Neg = neg / m; c.Zero = zero / m; c.Mean = num > 0 ? sum / num : 0; c.Distinct = set.Count / m; c.Date = dt / m; c.Letters = let / m; c.Arabic = ar / m; c.Barcode = bc / m; c.Phone = ph / m; c.Len = len / m;
    }
  }
  static bool Unique(string db, int tab, int col) { return App.Sql(db, "select count(*) = count(distinct c" + col + ") from imp_raw.t" + tab) == "t"; }

  static Dictionary<string, object> Field(GCol c, bool sure) { return Json.Of("ref", Ref(c), "sure", sure); }

  public static Dictionary<string, object> Run(string db) {
    var tabs = Load(db); int k = 0;
    foreach (var t in tabs) { Stats(db, t); App.Progress(100.0 * ++k / tabs.Count, "بيتعرف على الداتا"); }
    var map = Known.Match(tabs); bool known = map != null;
    if (map == null) {
      map = new Dictionary<string, object>();
      var it = Items(db, tabs); if (it != null) map["items"] = it;
      int itab = it == null ? 0 : (int)it["table"];
      var cu = Party(db, tabs, CustT, SuppT, itab, 0); if (cu != null) map["customers"] = cu;
      var su = Party(db, tabs, SuppT, CustT, itab, cu == null ? 0 : (int)cu["table"]); if (su != null) map["suppliers"] = su;
      map["qtyUnit"] = "pack";
    }
    return Json.Of("known", known, "map", map, "tables", tabs.Select(t => Json.Of("id", t.Id, "name", t.Name, "rows", t.N, "cols", t.Cols.Select(c => Json.Of("no", c.No, "name", c.Name, "sample", c.Sample.Take(3).ToList())).ToList())).ToList());
  }

  static Dictionary<string, object> Items(string db, List<GTab> tabs) {
    GTab best = null; double top = 0;
    foreach (var t in tabs) {
      double a, b, c, d; bool s; var u = new HashSet<int>();
      var n = Best("name", t, u, 1, out a, out s); if (n == null) continue;
      Best("price", t, u, 3, out b, out s); Best("barcode", t, u, 4, out c, out s); Best("qty", t, u, 4, out d, out s);
      if (b == 0 && c == 0 && d == 0 && Words(t.Norm, ItemT) == 0) continue;
      double x = a + b + c * 0.5 + d * 0.4 + Words(t.Norm, ItemT) * 1.5 - Words(t.Norm, MoveT) * 2 - Words(t.Norm, CustT) * 2 - Words(t.Norm, SuppT) * 2 + Math.Min(6, Math.Log10(Math.Max(1, t.N)) * 1.5);
      if (x > top) { top = x; best = t; }
    }
    if (best == null) return null;
    var f = new Dictionary<string, object>(); var used = new HashSet<int>(); double sc; bool sure; string key = "";
    // الكود الأول (id قبل code)، وبعده الباقي بالترتيب: كل خانة لحاجة واحدة
    foreach (var c in best.Cols.Select(c => new { c, s = Head("code", c.Norm) + Value("code", c) }).Where(x => x.s > 5).OrderByDescending(x => x.s)) if (Unique(db, best.Id, c.c.No)) { key = c.c.No.ToString(); used.Add(c.c.No); break; }
    foreach (string q in new[] { "name_ar", "name", "price", "cost", "expiry", "barcode", "qty", "pack", "maker", "category", "active" }) {
      var c = Best(q, best, used, q == "name" ? 1 : 4, out sc, out sure); if (c == null) continue;
      f[q] = Field(c, sure); used.Add(c.No);
    }
    // صف لكل تشغيلة: الكود بيتكرر، بس كل كود ليه اسم واحد
    if (key == "" && f.ContainsKey("name")) foreach (var c in best.Cols.Where(c => !used.Contains(c.No) && c.Fill > 0.99 && c.Date < 0.5 && Head("code", c.Norm) >= 7).OrderByDescending(c => Head("code", c.Norm)))
      if (App.Sql(db, "select count(distinct c" + c.No + ") = count(distinct (c" + c.No + ", c" + ((string)((Dictionary<string, object>)f["name"])["ref"]).Split('.')[1] + ")) from imp_raw.t" + best.Id) == "t") { key = c.No.ToString(); used.Add(c.No); break; }
    if (!f.ContainsKey("name") && f.ContainsKey("name_ar")) { f["name"] = f["name_ar"]; f.Remove("name_ar"); }
    if (key != "" && f.ContainsKey("barcode") && (string)((Dictionary<string, object>)f["barcode"])["ref"] == best.Id + "." + key) f.Remove("barcode");
    // الرصيد والصلاحية والباركود والتكلفة والسعر من جدول تاني مربوط بكود الصنف
    if (key != "") {
      GTab stock = null; double st = 0; GCol sq = null;
      foreach (var t in tabs) {
        if (t == best) continue; double w = Words(t.Norm, StockT) - Words(t.Norm, MoveT) * 1.5, s1; bool z; if (w < 0) continue;
        var c = Best("qty", t, new HashSet<int>(), 4, out s1, out z); if (c == null || w + s1 < 8) continue;
        double s2; if (Best("expiry", t, new HashSet<int>(), 4, out s2, out z) != null) s1 += 3;
        if (w + s1 > st && Links.Find(db, best.Id, t.Id, tabs) != null) { st = w + s1; stock = t; sq = c; }
      }
      if (stock != null) {
        bool take = !f.ContainsKey("qty");
        if (!take) {      // الاتنين موجودين: الجدول المفصّل ياخد مكانه لو إجماليه زي الرصيد اللي في الكارت، أو الكارت كله أصفار
          double a = Sum(db, (string)((Dictionary<string, object>)f["qty"])["ref"]), b = Sum(db, Ref(sq)); take = a == 0 || Math.Abs(a - b) <= 0.05 * Math.Max(Math.Abs(a), Math.Abs(b));
        }
        if (take) {
          var u = new HashSet<int> { sq.No }; f["qty"] = Field(sq, st >= 12);
          foreach (string q in new[] { "expiry", "cost" }) { var c = Best(q, stock, u, 4, out sc, out sure); if (c != null && (q == "expiry" || !f.ContainsKey("cost"))) { f[q] = Field(c, sure); u.Add(c.No); } }
        }
      }
      foreach (string q in new[] { "barcode", "price", "cost" }) {
        if (f.ContainsKey(q)) continue; double hi = 0; GCol win = null; bool ws = false;
        foreach (var t in tabs) {
          if (t == best || Words(t.Norm, MoveT) > 0) continue; var c = Best(q, t, new HashSet<int>(), 6, out sc, out sure); if (c == null || sc <= hi) continue;
          if (Links.Find(db, best.Id, t.Id, tabs) == null) continue; hi = sc; win = c; ws = sure;
        }
        if (win != null) f[q] = Field(win, ws);
      }
    }
    return Json.Of("table", best.Id, "key", key, "fields", f);
  }
  static double Sum(string db, string r) {
    string[] p = r.Split('.'); double d; double.TryParse(App.Sql(db, "select coalesce(sum(case when c" + p[1] + " ~ '^-?[0-9]+(\\.[0-9]+)?$' then c" + p[1] + "::numeric end), 0) from imp_raw.t" + p[0]), NumberStyles.Any, CultureInfo.InvariantCulture, out d); return d;
  }
  static Dictionary<string, object> Party(string db, List<GTab> tabs, string[] mine, string[] other, int skip, int skip2) {
    GTab best = null; double top = 5;
    foreach (var t in tabs) {
      if (t.Id == skip || t.Id == skip2) continue;
      double w = Words(t.Norm, mine); if (w == 0) continue;
      double a, b, c; bool s; if (Best("pname", t, new HashSet<int>(), 3, out a, out s) == null) continue;
      Best("phone", t, new HashSet<int>(), 4, out b, out s); Best("balance", t, new HashSet<int>(), 4, out c, out s);
      double x = w * 1.5 + a * 0.5 + b * 0.4 + c * 0.6 - Words(t.Norm, MoveT) * 2 - Words(t.Norm, other); if (x > top) { top = x; best = t; }
    }
    if (best == null) return null;
    var f = new Dictionary<string, object>(); var used = new HashSet<int>(); double sc; bool sure; string key = "";
    foreach (var c in best.Cols.Select(c => new { c, s = Head("pcode", c.Norm) + Value("pcode", c) }).Where(x => x.s > 5).OrderByDescending(x => x.s)) if (Unique(db, best.Id, c.c.No)) { key = c.c.No.ToString(); used.Add(c.c.No); break; }
    foreach (string q in new[] { "pname", "phone", "balance", "address" }) { var c = Best(q, best, used, 4, out sc, out sure); if (c == null) continue; f[q == "pname" ? "name" : q] = Field(c, sure); used.Add(c.No); }
    if (!f.ContainsKey("name")) return null;
    return Json.Of("table", best.Id, "key", key, "sign", 1, "fields", f);
  }
}

// الربط بين جدولين من الأكواد المشتركة: {خانة في الأصلي، خانة في التاني}
public static class Links {
  static readonly Dictionary<string, int[]> cache = new Dictionary<string, int[]>();
  public static int[] Find(string db, int main, int other, List<GTab> tabs, string who = "items") {
    string ck = main + "-" + other; int[] r; if (cache.TryGetValue(ck, out r)) return r;
    var m = tabs.First(t => t.Id == main); var o = tabs.First(t => t.Id == other); double top = 0.6; r = null;
    // أسماء خانة الكود في الجدول التاني (customer_id، كود العميل…)
    string names = who == "customers" ? "customer|client|patient|عميل|زبون" : who == "suppliers" ? "supplier|vendor|مورد" : " (item|product|drug|medicine|الصنف|صنف|المنتج) |item|صنف";
    string own = who == "items" ? "item|product|صنف" : names;
    var keys = m.Cols.Where(c => c.Fill > 0.98 && c.Distinct > 0.98 && c.Date < 0.5 && (c.Int > 0.98 || c.Len < 25)).Take(6).ToList();
    foreach (var k in keys) foreach (var c in o.Cols) {
      if (c.Date > 0.5 || c.Fill < 0.9 || Math.Abs(k.Letters - c.Letters) > 0.3) continue;
      bool same = c.Norm == k.Norm, named = Regex.IsMatch(" " + c.Norm + " ", names);
      if (!same && !named) continue;
      if (same && c.No == 1 && !named && o.Cols.Any(x => x != c && Regex.IsMatch(x.Norm, own))) continue;   // id بتاع الجدول التاني نفسه
      string[] q = App.Sql(db, "select count(*) || ' ' || count(k.v) from (select distinct c" + c.No + " as v from imp_raw.t" + other + " where c" + c.No + " is not null limit 3000) x left join (select distinct c" + k.No + " as v from imp_raw.t" + main + ") k using (v)").Split(' ');
      double n = double.Parse(q[0]), hit = n > 0 ? double.Parse(q[1]) / n : 0; hit += named ? 0.02 : 0; hit += k.Norm == c.Norm ? 0.01 : 0;
      if (hit > top) { top = hit; r = new[] { k.No, c.No }; }
    }
    cache[ck] = r; return r;
  }
}

// برنامج اتأكد عليه قبل كده: الخريطة بأسماء الجداول والخانات بس (مفيهاش أي داتا)، فالصيدلية اللي بعدها بنفس البرنامج ماتتسألش تاني
public static class Known {
  static IEnumerable<string> Files() { foreach (string d in new[] { Path.Combine(App.Root, "known"), Path.Combine(App.Web, @"agza\setup\known") }) if (Directory.Exists(d)) foreach (string f in Directory.GetFiles(d, "*.json")) yield return f; }
  // m: خريطة، fwd: من أرقام لأسماء ("جدول|خانة")، وإلا العكس. null = حاجة ناقصة
  static Dictionary<string, object> Conv(Dictionary<string, object> m, List<GTab> tabs, bool fwd) {
    var o = new Dictionary<string, object>();
    foreach (var kv in m) {
      var e = kv.Value as Dictionary<string, object>; if (e == null) { o[kv.Key] = kv.Value; continue; }
      GTab t = fwd ? tabs.FirstOrDefault(x => x.Id.ToString() == Json.Get(e, "table")) : tabs.FirstOrDefault(x => x.Name == Json.Get(e, "table")); if (t == null) return null;
      var n = new Dictionary<string, object>(e); n["table"] = fwd ? (object)t.Name : t.Id;
      string key = Json.Get(e, "key");
      if (key != "") { var c = fwd ? t.Cols.FirstOrDefault(x => x.No.ToString() == key) : t.Cols.FirstOrDefault(x => x.Name == key); if (c == null) return null; n["key"] = fwd ? c.Name : c.No.ToString(); }
      var fs = new Dictionary<string, object>();
      foreach (var f in Json.Sub(e, "fields")) {
        string r = Json.Get((Dictionary<string, object>)f.Value, "ref"); if (r == "") continue; string a, b;
        if (fwd) { a = r.Split('.')[0]; b = r.Split('.')[1]; } else { int i = r.IndexOf('|'); a = r.Substring(0, i); b = r.Substring(i + 1); }
        var ft = tabs.FirstOrDefault(x => fwd ? x.Id.ToString() == a : x.Name == a); var fc = ft == null ? null : ft.Cols.FirstOrDefault(x => fwd ? x.No.ToString() == b : x.Name == b); if (fc == null) return null;
        fs[f.Key] = Json.Of("ref", fwd ? ft.Name + "|" + fc.Name : ft.Id + "." + fc.No, "sure", true);
      }
      n["fields"] = fs; o[kv.Key] = n;
    }
    return o;
  }
  public static Dictionary<string, object> Match(List<GTab> tabs) {
    foreach (string f in Files()) { try { var m = Conv(Json.Sub(Json.Obj(File.ReadAllText(f, Encoding.UTF8)), "map"), tabs, false); if (m != null && m.ContainsKey("items")) return m; } catch (Exception e) { App.Log("known " + Path.GetFileName(f) + ": " + e.Message); } }
    return null;
  }
  public static void Save(Dictionary<string, object> map, List<GTab> tabs) {
    var m = Conv(map, tabs, true); if (m == null) return; string s = Json.Str(Json.Of("map", m)); if (s.Contains("|عمود ")) return;   // من غير عناوين: مايتعرفش
    string h; using (var a = System.Security.Cryptography.SHA1.Create()) h = BitConverter.ToString(a.ComputeHash(Encoding.UTF8.GetBytes(string.Join("\n", tabs.Select(t => t.Name).OrderBy(x => x, StringComparer.Ordinal))))).Replace("-", "").Substring(0, 12).ToLowerInvariant();
    Directory.CreateDirectory(Path.Combine(App.Root, "known")); File.WriteAllText(Path.Combine(App.Root, @"known\" + h + ".json"), s, App.Utf8);
  }
}
