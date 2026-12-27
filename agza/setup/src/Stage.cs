// نقل اللي صاحب الصيدلية أكد عليه: imp_raw + الخريطة ← stage (نفس الجداول اللي بيقرا منها ph.import_history بتاع فارما فلاي)
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

public static class Stage {
  class Lot { public DateTime? Exp; public decimal Qty; public decimal? Cost, Price; }
  class It { public HashSet<DateTime> Exps = new HashSet<DateTime>(); public long Code; public string Old, Name, Ar, Maker, Cat; public decimal? Price, Cost; public int Pack = 1; public bool On = true; public List<string> Bars = new List<string>(); public List<Lot> Lots = new List<Lot>(); }
  static readonly CultureInfo Inv = CultureInfo.InvariantCulture;
  static string N(decimal? d) { return d == null ? "" : d.Value.ToString("0.######", Inv); }
  static string Arr(IEnumerable<string> v) { return "{" + string.Join(",", v.Select(x => "\"" + x.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"")) + "}"; }

  // سطر «الإجمالي» اللي في آخر الكشف: مش صنف ولا عميل
  static readonly Regex Total = new Regex(@"^(ال)?[اإ]جمال[يى](\s|$)|^(ال)?مجموع(\s|$)|^((grand|sub)[ -]?)?totals?([ :-]+(of|the|all|items?|products?|drugs?|customers?|clients?|suppliers?|vendors?|qty|quantity|stock|count|amount|value|cost|price|balance|sum|general))*$", RegexOptions.IgnoreCase);
  static bool IsTotal(string s) { return Total.IsMatch((s ?? "").Trim(' ', ':', '=', '-', '.', '*')); }
  static bool Blank(string s) { s = (s ?? "").Trim(); return s == "" || s.Trim('-', '_', '.') == "" || s.Equals("null", StringComparison.OrdinalIgnoreCase); }
  // رصيد بالسالب على تشغيلة: بيتخصم من نفس الصلاحية، وبعدها من الأقرب. اللي مالوش يتخصم منه بيبقى صفر
  static void Settle(It it) {
    foreach (var m in it.Lots.Where(l => l.Qty < 0).ToList()) {
      decimal need = -m.Qty; it.Lots.Remove(m);
      foreach (var l in it.Lots.Where(x => x.Qty > 0).OrderBy(x => x.Exp == m.Exp ? 0 : 1).ThenBy(x => x.Exp ?? DateTime.MaxValue).ToList()) { decimal t = Math.Min(need, l.Qty); l.Qty -= t; need -= t; if (need == 0) break; }
    }
  }

  class Src { public List<string[]> Rows; public Dictionary<string, int> At = new Dictionary<string, int>(); public string G(string[] r, string f) { int i; return At.TryGetValue(f, out i) ? r[i] : ""; } public bool Has(string f) { return At.ContainsKey(f); } }
  // خانات الجدول الأساسي في استعلام واحد (وبنفس ترتيب النسخة)
  static Src Main(string db, int tab, string key, Dictionary<string, string> refs) {
    var s = new Src(); var sel = new List<string> { key == "" ? "null" : "c" + int.Parse(key) }; s.At["key"] = 0;
    foreach (var kv in refs) { var p = kv.Value.Split('.'); if (int.Parse(p[0]) != tab) continue; s.At[kv.Key] = sel.Count; sel.Add("c" + int.Parse(p[1])); }
    s.Rows = App.Rows(db, "select " + string.Join(",", sel) + " from imp_raw.t" + tab + " order by ctid"); return s;
  }
  static Dictionary<string, string> Refs(Dictionary<string, object> e) {
    var d = new Dictionary<string, string>(); foreach (var kv in Json.Sub(e, "fields")) { string r = kv.Value is string ? (string)kv.Value : Json.Get((Dictionary<string, object>)kv.Value, "ref"); if (Regex.IsMatch(r, @"^\d+\.\d+$")) d[kv.Key] = r; } return d;
  }

  public static Dictionary<string, object> Run(string db, Dictionary<string, object> map) {
    var tabs = Guess.Load(db); var items = Json.Sub(map, "items"); if (items == null) throw new AgzaError("محدش قال أنهي جدول فيه الأصناف");
    var refs = Refs(items); if (!refs.ContainsKey("name")) throw new AgzaError("لازم تختار خانة اسم الصنف");
    int main = int.Parse(Json.Get(items, "table")); string key = Json.Get(items, "key");
    if (refs["name"].Split('.')[0] != main.ToString()) { main = int.Parse(refs["name"].Split('.')[0]); key = ""; }
    if (key != "" && tabs.First(t => t.Id == main).Cols.All(c => c.No.ToString() != key)) key = "";
    bool units = Json.Get(map, "qtyUnit") == "unit"; int noName = 0, totals = 0, badDates = 0, badQty = 0, badPrice = 0;
    var src = Main(db, main, key, refs);
    var list = new List<It>(); var by = new Dictionary<string, It>(StringComparer.Ordinal);
    bool mdy = src.Has("expiry") && Txt.Mdy(src.Rows.Select(r => src.G(r, "expiry")));
    string inv = src.Has("active") ? Txt.Norm(tabs.First(t => t.Id == main).Cols.First(c => c.No.ToString() == refs["active"].Split('.')[1]).Name) : "";
    bool off = Regex.IsMatch(inv, "delet|inactive|disab|stop|موقوف|محذوف|ملغي");
    Func<string, decimal?> num = s => { decimal d; return Txt.Num(s, out d) ? (decimal?)d : null; };
    // الرصيد زي ما هو في النسخة، من قبل أي ربط: بيه الشاشة بتقارن، فأي رصيد مالقاش صنفه بيبان فرق
    var raw = new Dictionary<object, decimal>(); decimal run = 0;
    Func<object, string, decimal> add = (k, q) => { decimal? n = num(q); if (n == null) { if (!Blank(q)) badQty++; return 0; } decimal v; raw.TryGetValue(k, out v); raw[k] = v + n.Value; run += n.Value; return n.Value; };
    Func<string, bool> last = q => { decimal? n = num(q); return n != null && run > 0 && Math.Abs(n.Value - run) < 0.01m; };      // سطر من غير اسم ورصيده = مجموع اللي فوقه: الإجمالي
    Action<It, string, string, string, string> lot = (it, q, e, c, p) => {
      decimal? n = num(q); if (n == null || n == 0) return; DateTime d; DateTime? ex = Txt.Date(e, mdy, out d) ? (DateTime?)d : null; if (!Blank(e) && ex == null) badDates++;
      var l = it.Lots.FirstOrDefault(x => x.Exp == ex && x.Cost == num(c)); if (l == null) it.Lots.Add(l = new Lot { Exp = ex, Cost = num(c), Price = num(p) }); l.Qty += n.Value;
    };
    // صلاحية مكتوبة في مكان غير الرصيد (كارت الصنف والرصيد في جدول المخزن): بتتحط على رصيد الصنف في الآخر
    Action<It, string> exp = (it, e) => { DateTime d; if (Txt.Date(e, mdy, out d)) it.Exps.Add(d); else if (!Blank(e)) badDates++; };
    bool sameQty = src.Has("qty"), sameExp = src.Has("expiry"), anyMdy = mdy; int nearExp = 0;
    foreach (var r in src.Rows) {
      string name = Regex.Replace(src.G(r, "name"), @"\s+", " ").Trim(), ar = Regex.Replace(src.G(r, "name_ar"), @"\s+", " ").Trim(); if (name == "") { name = ar; ar = ""; } 
      if (IsTotal(name) || name.Length < 2 && r.Any(IsTotal)) { totals++; continue; }
      if (name.Length < 2) { if (sameQty && last(src.G(r, "qty"))) { totals++; continue; } noName++; if (sameQty) add("?" + noName, src.G(r, "qty")); continue; }
      string k = key != "" && r[0] != "" ? "#" + r[0] : Txt.NameKey(name); It it;
      if (!by.TryGetValue(k, out it)) {
        by[k] = it = new It { Old = r[0], Name = name, Ar = ar == name ? "" : ar, Maker = src.G(r, "maker"), Cat = src.G(r, "category") }; list.Add(it);
        decimal? pk = num(src.G(r, "pack")); if (pk != null && pk >= 1 && pk <= 1000 && pk == Math.Floor(pk.Value)) it.Pack = (int)pk;
        string a = src.G(r, "active").Trim().ToLowerInvariant(); if (src.Has("active") && a != "") { bool yes = a == "1" || a == "true" || a == "yes" || a == "y" || a == "نعم" || a == "-1"; it.On = off ? !yes : yes; }
      }
      decimal? pr = num(src.G(r, "price")), co = num(src.G(r, "cost")); if (pr == null && !Blank(src.G(r, "price"))) badPrice++; if (pr > 0 && (it.Price == null || pr > it.Price)) it.Price = pr; if (co > 0) it.Cost = co;
      foreach (string b in Regex.Split(Txt.Digits(src.G(r, "barcode")), @"[\s,;/|]+")) if (b != "" && !it.Bars.Contains(b)) it.Bars.Add(b);
      if (sameQty) add(it, src.G(r, "qty"));
      if (sameQty) lot(it, src.G(r, "qty"), src.G(r, "expiry"), src.G(r, "cost"), src.G(r, "price")); else if (sameExp) exp(it, src.G(r, "expiry"));
    }
    App.Progress(30, "بينقل الأصناف: " + list.Count.ToString("N0", Inv));

    // خانات من جداول تانية، مربوطة بالكود
    foreach (var g in refs.Where(x => x.Value.Split('.')[0] != main.ToString()).GroupBy(x => int.Parse(x.Value.Split('.')[0]))) {
      var link = Links.Find(db, main, g.Key, Stats(db, tabs, main, g.Key)); if (link == null) throw new AgzaError("جدول «" + tabs.First(t => t.Id == g.Key).Name + "» مش عارف أربطه بجدول الأصناف: مفيش كود مشترك بينهم");
      var mk = new Dictionary<string, It>(StringComparer.Ordinal);
      if (key == link[0].ToString()) { foreach (var it in list) if (it.Old != "") mk[it.Old] = it; }
      else { var nk = App.Rows(db, "select " + (key == "" ? "null" : "c" + key) + ", c" + link[0] + ", c" + refs["name"].Split('.')[1] + " from imp_raw.t" + main); foreach (var r in nk) { It it; if (by.TryGetValue(key != "" && r[0] != "" ? "#" + r[0] : Txt.NameKey(r[2]), out it) && r[1] != "") mk[r[1]] = it; } }
      var fs = g.ToList(); var o = new Src(); for (int i = 0; i < fs.Count; i++) o.At[fs[i].Key] = i + 1;
      o.Rows = App.Rows(db, "select c" + link[1] + "," + string.Join(",", fs.Select(x => "c" + int.Parse(x.Value.Split('.')[1]))) + " from imp_raw.t" + g.Key + " order by ctid");
      if (o.Has("expiry")) { mdy = Txt.Mdy(o.Rows.Select(r => o.G(r, "expiry"))); anyMdy |= mdy; }
      foreach (var r in o.Rows) {
        It it; bool known = mk.TryGetValue(r[0], out it);
        if (o.Has("qty")) { if (IsTotal(r[0]) || r[0] == "" && last(o.G(r, "qty"))) continue; add(known ? (object)it : "!" + r[0], o.G(r, "qty")); }
        if (!known) continue;
        decimal? pr = num(o.G(r, "price")), co = num(o.G(r, "cost")); if (pr == null && !Blank(o.G(r, "price"))) badPrice++; if (pr > 0) it.Price = pr; if (co > 0) it.Cost = co;
        foreach (string b in Regex.Split(Txt.Digits(o.G(r, "barcode")), @"[\s,;/|]+")) if (b != "" && !it.Bars.Contains(b)) it.Bars.Add(b);
        if (o.Has("qty")) lot(it, o.G(r, "qty"), o.G(r, "expiry"), o.G(r, "cost"), o.G(r, "price"));
        else if (o.Has("expiry")) exp(it, o.G(r, "expiry"));
        string mkr = o.G(r, "maker"); if (mkr != "") it.Maker = mkr; string cat = o.G(r, "category"); if (cat != "") it.Cat = cat;
      }
    }

    foreach (var it in list) if (it.Exps.Count > 0 && it.Lots.Any(l => l.Exp == null)) { if (it.Exps.Count > 1) nearExp++; foreach (var l in it.Lots) if (l.Exp == null) l.Exp = it.Exps.Min(); }
    foreach (var it in list) Settle(it);

    // الأكواد: لو كود البرنامج القديم رقم بسيط يفضل هو كود الصنف في أجزا، وإلا كود جديد والقديم بيبقى باركود
    var taken = new HashSet<long>(); long c0;
    foreach (var it in list) if (it.Old != "" && long.TryParse(it.Old, NumberStyles.None, Inv, out c0) && c0 >= 2 && c0 <= 899999 && it.Old == c0.ToString(Inv) && taken.Add(c0)) it.Code = c0;
    long next = Math.Max(1001, taken.Count > 0 ? taken.Max() + 1 : 0); if (next + list.Count > 899999) next = Enumerable.Range(1001, 898998).Select(x => (long)x).FirstOrDefault(x => !taken.Contains(x));
    foreach (var it in list) if (it.Code == 0) { while (taken.Contains(next)) next++; it.Code = next; taken.Add(next++); if (it.Old != "" && !it.Bars.Contains(it.Old)) it.Bars.Add(it.Old); }
    var okBar = new Regex("^[0-9A-Za-z-]{4,40}$"); long rounded = 0;

    string dir = Path.Combine(App.Uploads, "stage-" + System.Diagnostics.Process.GetCurrentProcess().Id); Directory.CreateDirectory(dir);
    try {
      using (var wi = W(dir, "items")) using (var wb = W(dir, "batches")) using (var ws = W(dir, "stock"))
        foreach (var it in list) {
          Csv.Write(wi, new[] { it.Code.ToString(Inv), Cut(it.Name, 250), Cut(it.Ar, 250), it.Pack.ToString(Inv), it.Price > 0 ? N(Math.Round(it.Price.Value, 2)) : "", Cut(Txt2(it.Cat), 80), Cut(Txt2(it.Maker), 120), it.On ? "t" : "f", Arr(it.Bars.Where(b => okBar.IsMatch(b))) });
          int k = 0;
          if (it.Lots.Count == 0 && it.Cost > 0) it.Lots.Add(new Lot { Cost = it.Cost });        // من غير رصيد: التكلفة بتتحفظ على تشغيلة فاضية
          foreach (var l in it.Lots) {
            string bk = "O:" + it.Code + "#" + ++k; decimal? cost = l.Cost > 0 ? l.Cost : it.Cost, price = l.Price > 0 ? l.Price : it.Price;
            Csv.Write(wb, new[] { bk, it.Code.ToString(Inv), l.Exp == null ? "" : l.Exp.Value.ToString("yyyy-MM-dd", Inv), price > 0 ? N(Math.Round(price.Value, 2)) : "", cost > 0 ? N(Math.Round(cost.Value / it.Pack, 6)) : "" });
            decimal q = Math.Round(units ? l.Qty : l.Qty * it.Pack, 3); if (q != (units ? l.Qty : l.Qty * it.Pack)) rounded++; if (q == 0) continue;
            Csv.Write(ws, new[] { "1", it.Code.ToString(Inv), bk, N(q) });
          }
        }
      App.Sql(db, "truncate stage.items, stage.batches, stage.current_stock, stage.customers, stage.suppliers, stage.current_balances, stage.locations;\n" +
        "insert into stage.locations (code, name, kind, counts_as_stock, is_default_sale) values ('1', 'المخزن الرئيسي', 'main', true, true), ('2', 'مخزن الهالك ومنتهي الصلاحية', 'damaged', false, false);");
      App.CopyIn(db, "stage.items (code, name_en, name_ar, pack_parts, public_price, category, manufacturer, active, barcodes)", Path.Combine(dir, "items.csv"));
      App.CopyIn(db, "stage.batches (batch_key, item_code, expiry, public_price, unit_cost)", Path.Combine(dir, "batches.csv"));
      App.CopyIn(db, "stage.current_stock (location_code, item_code, batch_key, qty_units)", Path.Combine(dir, "stock.csv"));
      App.Progress(60, "بينقل العملاء والموردين");
      var res = Json.Of("items", list.Count, "noName", noName, "merged", src.Rows.Count - noName - totals - list.Count, "noPrice", list.Count(i => !(i.Price > 0)), "noCost", list.Count(i => !(i.Cost > 0) && i.Lots.All(l => !(l.Cost > 0))), "withStock", raw.Values.Count(v => v > 0),
        "qtyOld", raw.Values.Where(v => v > 0).Sum(), "unit", units ? "unit" : "pack", "rounded", rounded, "negatives", raw.Values.Count(v => v < 0), "badDates", badDates, "totals", totals, "nearExp", nearExp, "mdy", anyMdy, "badQty", badQty, "badPrice", badPrice,
        "unlinked", raw.Count(v => v.Value > 0 && v.Key is string && ((string)v.Key)[0] == '!'), "unnamed", raw.Count(v => v.Value > 0 && v.Key is string && ((string)v.Key)[0] == '?'), "cut", CutTabs(db, map), "expiries", list.Sum(i => i.Lots.Count(l => l.Exp != null && l.Qty > 0)), "barcodes", list.Count(i => i.Bars.Any(b => okBar.IsMatch(b))));
      foreach (string who in new[] { "customers", "suppliers" }) res[who] = Party(db, dir, who, Json.Sub(map, who), tabs);
      Known.Save(map, tabs);
      return res;
    } finally { try { Directory.Delete(dir, true); } catch { } }
  }
  // «010-1234 5678» رقم واحد، و«01001234567 / 01112345678» رقمين
  static readonly Regex Mobile = new Regex(@"^(\+?2)?0?1[0125]\d{8}$");
  static List<string> Phones(string s) {
    var l = new List<string>();
    foreach (string part in Regex.Split(Txt.Digits(s ?? ""), @"[,;/\\|،؛\r\n]+|\s+-\s+|\s{2,}")) {
      var tok = Regex.Split(part, @"[^\d+]+").Where(x => x.Length >= 8).ToList(); string all = Regex.Replace(part, @"[^\d]", "");
      if (tok.Any(x => Mobile.IsMatch(x))) l.AddRange(tok.Where(x => Mobile.IsMatch(x))); else if (all.Length >= 8 && all.Length <= 13) l.Add((part.TrimStart().StartsWith("+") ? "+" : "") + all); else l.AddRange(tok);
    }
    return l.Select(x => x.Length == 10 && x[0] == '1' ? "0" + x : x).Distinct().ToList();
  }
  static string Txt2(string s) { s = (s ?? "").Trim(); return s.Any(char.IsLetter) ? s : ""; }       // رقم مجموعة من غير اسم = مش تصنيف
  static string Cut(string s, int n) { s = s ?? ""; return s.Length > n ? s.Substring(0, n) : s; }
  static StreamWriter W(string dir, string n) { return new StreamWriter(Path.Combine(dir, n + ".csv"), false, App.Utf8, 1 << 16); }
  static List<GTab> Stats(string db, List<GTab> tabs, int a, int b) { foreach (var t in tabs) if (t.Id == a || t.Id == b) Guess.Measure(db, t); return tabs; }
  // جدول مستخدم في النقل ومااتقراش كله (أكتر من 3 مليون سطر): لازم يتقال
  static string CutTabs(string db, Dictionary<string, object> map) {
    var ids = new HashSet<string>(); foreach (string who in new[] { "items", "customers", "suppliers" }) { var e = Json.Sub(map, who); if (e != null && Json.Sub(e, "fields") != null) foreach (string r in Refs(e).Values) ids.Add(r.Split('.')[0]); }
    return ids.Count == 0 ? "" : App.Sql(db, "select coalesce(string_agg(name, '، ' order by id), '') from imp_raw.tabs where cut and id in (" + string.Join(",", ids) + ")");
  }

  static Dictionary<string, object> Party(string db, string dir, string who, Dictionary<string, object> e, List<GTab> tabs) {
    var zero = Json.Of("count", 0, "with", 0, "sum", 0m, "lost", 0, "bad", 0, "none", true); if (e == null || Json.Sub(e, "fields") == null) return zero;
    var refs = Refs(e); if (!refs.ContainsKey("name")) return zero; int main = int.Parse(refs["name"].Split('.')[0]);
    var s = Main(db, main, Json.Get(e, "table") == main.ToString() ? Json.Get(e, "key") : "", refs.Where(x => x.Value.Split('.')[0] == main.ToString()).ToDictionary(x => x.Key, x => x.Value));
    // تليفون أو حساب في جدول تاني: بيتربط بالكود. أكتر من سطر للاسم الواحد = مش عارفين أنهي حسابه، فبيقف بدل ما يخمّن
    string arWho = who == "customers" ? "العملاء" : "الموردين"; var ext = new Dictionary<string, Dictionary<string, string>>(); string[] keys = null; int lk = 0;
    foreach (var g in refs.Where(x => x.Value.Split('.')[0] != main.ToString()).GroupBy(x => int.Parse(x.Value.Split('.')[0]))) {
      string tn = tabs.First(t => t.Id == g.Key).Name; var link = Links.Find(db, main, g.Key, Stats(db, tabs, main, g.Key), who);
      if (link == null || lk != 0 && lk != link[0]) throw new AgzaError("جدول «" + tn + "» مش عارف أربطه بجدول " + arWho + ": مفيش كود مشترك بينهم. اختار الخانة من نفس جدول الأسماء"); lk = link[0];
      foreach (var f in g) {
        var d = ext[f.Key] = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var x in App.Rows(db, "select c" + link[1] + ", c" + int.Parse(f.Value.Split('.')[1]) + " from imp_raw.t" + g.Key + " where c" + link[1] + " is not null order by ctid")) {
          if (f.Key == "balance" && d.ContainsKey(x[0])) throw new AgzaError("جدول «" + tn + "» فيه أكتر من سطر للاسم الواحد، فمش عارف أنهي سطر هو الحساب. اختار خانة الحساب من جدول " + arWho + " نفسه"); d[x[0]] = x[1];
        }
      }
    }
    if (lk != 0) keys = App.Rows(db, "select c" + lk + " from imp_raw.t" + main + " order by ctid").Select(x => x[0]).ToArray();
    int sign = Json.Get(e, "sign") == "-1" ? -1 : 1, n = 0, with = 0, lost = 0, bad = 0, row = -1; decimal sum = 0, all = 0; var seen = new HashSet<string>();
    var balances = new Dictionary<string, decimal>();
    using (var w = W(dir, who)) foreach (var r in s.Rows) {
      row++; Func<string, string> get = f => { Dictionary<string, string> d; string v; return ext.TryGetValue(f, out d) ? (d.TryGetValue(keys[row], out v) ? v : "") : s.G(r, f); };
      string name = Regex.Replace(s.G(r, "name"), @"\s+", " ").Trim(), bt = get("balance"); decimal b; bool num = Txt.Num(bt, out b); if (!num && !Blank(bt)) bad++; b = num ? Math.Round(b * sign, 2) : 0;
      if (IsTotal(name) || name.Length < 2 && r.Any(IsTotal)) continue;
      if (name.Length < 2) { if (b != 0 && !(all != 0 && Math.Abs(b - all) < 0.01m)) { lost++; all += b; } continue; }      // حساب من غير اسم: مااتنقلش، وبيبان فرق
      n++; all += b;
      string code = r[0] != "" ? r[0] : "N" + n; if (!seen.Add(code)) { code = code + "-" + n; seen.Add(code); }
      var ph = Phones(get("phone"));
      if (b != 0) { balances[code] = b; with++; sum += b; }
      if (who == "customers") Csv.Write(w, new[] { code, Cut(name, 80), Arr(ph), Cut(get("address"), 300) }); else Csv.Write(w, new[] { code, Cut(name, 80), "warehouse", ph.FirstOrDefault() ?? "" });
    }
    using (var w = W(dir, "bal")) foreach (var b in balances) Csv.Write(w, new[] { who == "customers" ? "customer" : "supplier", b.Key, N(b.Value) });
    App.CopyIn(db, who == "customers" ? "stage.customers (code, name, phones, address)" : "stage.suppliers (code, name, kind, phone)", Path.Combine(dir, who + ".csv"));
    App.CopyIn(db, "stage.current_balances (party_type, party_code, balance)", Path.Combine(dir, "bal.csv"));
    return Json.Of("count", n, "with", with, "sum", all, "moved", sum, "lost", lost, "bad", bad, "none", false);
  }
}
