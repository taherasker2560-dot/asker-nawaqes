// تنزيل النسخة من رابط: رابط ملف مباشر، أو رابط مشاركة Google Drive / Dropbox / OneDrive
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

public static class Fetch {
  public static string Direct(string u) {
    Match m;
    if ((m = Regex.Match(u, @"^https?://(?:drive|docs)\.google\.com/(?:.*?/d/([\w-]{20,})|.*?[?&]id=([\w-]{20,}))")).Success) {
      string id = m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value;
      if (u.Contains("/spreadsheets/")) return "https://docs.google.com/spreadsheets/d/" + id + "/export?format=xlsx";
      return "https://drive.usercontent.google.com/download?id=" + id + "&export=download&confirm=t";
    }
    if (Regex.IsMatch(u, @"^https?://(www\.)?dropbox\.com/")) { u = Regex.Replace(u, @"([?&])dl=0", "$1dl=1"); if (!Regex.IsMatch(u, @"[?&]dl=1")) u += (u.Contains("?") ? "&" : "?") + "dl=1"; return u; }
    if (Regex.IsMatch(u, @"^https?://(1drv\.ms|onedrive\.live\.com)/")) return "https://api.onedrive.com/v1.0/shares/u!" + Convert.ToBase64String(Encoding.UTF8.GetBytes(u)).TrimEnd('=').Replace('/', '_').Replace('+', '-') + "/root/content";
    return u;
  }
  static string Name(WebResponse r) {
    string cd = r.Headers["Content-Disposition"] ?? "", n = ""; Match m;
    if ((m = Regex.Match(cd, @"filename\*=UTF-8''([^;]+)", RegexOptions.IgnoreCase)).Success) n = Uri.UnescapeDataString(m.Groups[1].Value); else if ((m = Regex.Match(cd, "filename=\"?([^\";]+)", RegexOptions.IgnoreCase)).Success) n = m.Groups[1].Value;
    if (n == "") n = Uri.UnescapeDataString(Path.GetFileName(r.ResponseUri.AbsolutePath));
    n = Regex.Replace(Path.GetFileName(n.Replace('/', '\\')), "[<>:\"|?*\\x00-\\x1f]", "_").Trim(' ', '.'); return n == "" ? "backup" : n;
  }
  public static Dictionary<string, object> Run(string url, string dir, string what) {
    ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; ServicePointManager.Expect100Continue = false; Directory.CreateDirectory(dir);
    var q = (HttpWebRequest)WebRequest.Create(Direct(url)); q.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"; q.AllowAutoRedirect = true; q.Timeout = 60000; q.ReadWriteTimeout = 120000; q.CookieContainer = new CookieContainer();
    try {
      using (var r = (HttpWebResponse)q.GetResponse()) {
        if ((r.ContentType ?? "").StartsWith("text/html", StringComparison.OrdinalIgnoreCase)) throw new AgzaError("الرابط بيفتح صفحة مش ملف. خلي الملف «متاح لأي حد معاه الرابط»، أو نزّله وارميه هنا");
        string f = Path.Combine(dir, Name(r)); long len = r.ContentLength, n = 0; var b = new byte[1 << 17]; int k; DateTime last = DateTime.MinValue;
        if (len > 0 && new DriveInfo(Path.GetPathRoot(Path.GetFullPath(dir))).AvailableFreeSpace < len * 2 + (1L << 30)) throw new AgzaError("المساحة اللي على الهارد مش كفاية للنسخة دي");
        using (var s = r.GetResponseStream()) using (var w = File.Create(f)) while ((k = s.Read(b, 0, b.Length)) > 0) {
          w.Write(b, 0, k); n += k; if ((len > 0 && len < 1 << 20) || (DateTime.UtcNow - last).TotalMilliseconds < 700) continue; last = DateTime.UtcNow;
          App.Progress(len > 0 ? 100.0 * n / len : -1, "بينزّل " + what + ": " + (n >> 20) + (len > 0 ? " من " + (len >> 20) : "") + " ميجا");
        }
        if (len > 0 && n != len) throw new AgzaError("النسخة مانزلتش كاملة: جرّب تاني");
        return Json.Of("path", f);
      }
    } catch (WebException e) {
      var h = e.Response as HttpWebResponse; int c = h == null ? 0 : (int)h.StatusCode;
      throw new AgzaError(c == 404 || c == 410 ? "الملف مش موجود على الرابط ده" : c == 401 || c == 403 ? "الرابط مقفول: خلي الملف «متاح لأي حد معاه الرابط»" : c > 0 ? "الموقع رد بخطأ " + c : "الرابط مافتحش: اتأكد من الإنترنت ومن الرابط");
    }
  }
}
