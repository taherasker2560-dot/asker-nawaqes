package com.askerpharmacy.work

/** The plain rules of the app (no Android in here, so the JVM tests run them as they are). */
object Plain {
    const val SYSTEM = "https://taherasker2560-dot.github.io/asker-nawaqes/asker-nawaqes-arabic.html"
    const val FN = "https://qwrzdjdgvanmhaicncuk.supabase.co/functions/v1/asker-work"
    // the server answers only the pharmacy's own page: the app says it comes from there
    const val ORIGIN = "https://taherasker2560-dot.github.io"
    const val RELEASE = "https://github.com/taherasker2560-dot/asker-nawaqes/releases/download/work-build/"
    const val APK = RELEASE + "asker-work.apk"
    const val LATEST = RELEASE + "asker-work.json"

    /** One work alert, as Google's push brings it (data message: id, title, body, say, tab, view). */
    data class Alert(val id: String, val title: String, val body: String, val say: String, val tab: String, val view: String)

    private val word = Regex("^[a-z]{1,20}$")

    /** A push's words, cleaned; null when it has no title (not one of ours). */
    fun alert(data: Map<String, String>): Alert? {
        val title = (data["title"] ?: "").trim().take(80)
        if (title.isEmpty()) return null
        val tab = (data["tab"] ?: "").trim().takeIf { word.matches(it) } ?: ""
        val view = (data["view"] ?: "").trim().takeIf { word.matches(it) } ?: ""
        return Alert(
            id = (data["id"] ?: "").filter { it.isDigit() }.take(20),
            title = title,
            body = (data["body"] ?: "").trim().take(200),
            say = (data["say"] ?: "").trim().take(200),
            tab = tab,
            view = view,
        )
    }

    /** Where a tap on the notification goes: the system in Chrome, on the alert's section. */
    fun openUrl(tab: String, view: String): String {
        if (tab.isEmpty()) return SYSTEM
        return SYSTEM + "?tab=" + tab + (if (view.isEmpty()) "" else "&view=$view")
    }

    /** The one-time code of the system's join link askerwork://pair?c=<32 hex>; null for anything else. */
    fun pairCode(link: String?): String? {
        val m = Regex("^askerwork://pair/?\\?(?:[^#]*&)?c=([0-9a-f]{32})(?:[&#].*)?$").find(link ?: "") ?: return null
        return m.groupValues[1]
    }

    fun esc(s: String): String = buildString {
        for (ch in s) when {
            ch == '\\' -> append("\\\\")
            ch == '"' -> append("\\\"")
            ch < ' ' -> append(' ')
            else -> append(ch)
        }
    }

    /** What the app sends the server to join this phone to its user (the code came from the system, the token from Google). */
    fun pairBody(code: String, token: String, version: String): String =
        "{\"action\":\"pair\",\"code\":\"${esc(code)}\",\"token\":\"${esc(token)}\",\"version\":\"${esc(version)}\"}"

    /** Google gave this phone a new token: the server is told with the phone's own key (from the join). */
    fun tokenBody(device: String, secret: String, token: String, version: String): String =
        "{\"action\":\"token\",\"device\":\"${esc(device)}\",\"secret\":\"${esc(secret)}\",\"token\":\"${esc(token)}\",\"version\":\"${esc(version)}\"}"

    /** The build number of the newest app on the release ({"code":N,…}); null when it cannot be read. */
    fun latestCode(json: String?): Int? = Regex("\"code\"\\s*:\\s*(\\d{1,9})").find(json ?: "")?.groupValues?.get(1)?.toIntOrNull()

    /** A field of the server's small JSON answer, without a JSON library (the JVM tests have none): strings and booleans only. */
    fun field(json: String?, name: String): String? {
        val j = json ?: return null
        Regex("\"" + Regex.escape(name) + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").find(j)?.let { return it.groupValues[1].replace("\\\"", "\"").replace("\\\\", "\\") }
        Regex("\"" + Regex.escape(name) + "\"\\s*:\\s*(true|false)").find(j)?.let { return it.groupValues[1] }
        return null
    }

    /** The server's reasons in his words. */
    fun pairError(code: String?): String = when (code) {
        "code" -> "الكود خلص أو اتستخدم قبل كده. ارجع للسيستم ودوس «📢 التنبيه الناطق» تاني."
        "user" -> "الحساب ده مش شغال دلوقتي. كلّم صاحب الصيدلية."
        "push" -> "التطبيق ده لسه ما اتوصلش بخدمة جوجل للتنبيهات. استنى تحديث جاي."
        "net" -> "مفيش نت دلوقتي. جرّب تاني."
        else -> "التوصيل ما تمّش. جرّب تاني من السيستم."
    }
}
