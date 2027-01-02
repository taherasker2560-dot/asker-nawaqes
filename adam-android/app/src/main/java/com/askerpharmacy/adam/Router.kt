package com.askerpharmacy.adam

import java.text.Normalizer
import java.util.Locale

/**
 * Who answers a sentence of his (2027-01-02: Adam has the system's own conversation inside him, TalkPage.kt):
 *  PHONE  a call, an alarm, a timer, opening a page or an app, the colours, a list read item by item: the fast brain, then the laptop's
 *         phone assistant, as it was;
 *  QUICK  the price of ONE product, or how many packs of it there are: the fast brain in about two seconds; what it cannot answer goes to the page;
 *  PAGE   everything else: questions, accounts, and every operation (read to him from its card, done only after his «أيوه»).
 * When in doubt it is PAGE: that one can answer anything, only slower. No Android in this file: RouterTest runs on the build machine.
 */
object Router {
    enum class Way { PHONE, QUICK, PAGE }

    fun plain(s: String): String = Normalizer.normalize(s.lowercase(Locale.ROOT), Normalizer.Form.NFKC)
        .replace(Regex("[\\u064B-\\u0652\\u0640]"), "")
        .replace(Regex("[أإآٱ]"), "ا").replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
        .replace(Regex("[^\\p{L}\\p{Nd} ]"), " ").replace(Regex("\\s+"), " ").trim()

    private val POLITE = Regex("^(?:(?:يا ادم|ادم|يا عم|طيب|طب|بقولك|ممكن|لو سمحت|من فضلك|عايزك|عاوزك|عايز|عاوز|انا) )+")
    private val CALL = Regex("^(?:اتصل|اتصلي|اتصللي|رن|رنلي|رني|كلم|كلملي|كلمه|كلمها|كلملي|تتصل|تكلم|ترن)(?: |$)")
    private val ALARM = Regex("(?:^|\\s)(?:منبه|المنبه|مؤقت|موقت|الموقت|تايمر|التايمر|صحيني|تصحيني)(?: |$)")
    private val REMIND = Regex("^(?:فكرني|ذكرني|تفكرني|تذكرني)(?: |$)")
    private val OPEN = Regex("^(?:افتح|افتحلي|افتحي|تفتح|تفتحلي|وريني صفحه|ابحث|ابحثلي)(?: |$)")
    private val READ = Regex("^(?:اقرا|اقرالي|اقرلي|تقرا|تقرالي)(?: |$)")
    private val LOOK = Regex("(?:^|\\s)(?:لون|اللون|الالوان|الوان|الوضع الليلي|الغامق|الفاتح)(?: |$)")
    private val DEVICE = Regex("^(?:شغل|شغلي|طفي|اطفي|اقفل|قفل|نيم|ريستارت|اعمل ريستارت)(?: \\S+){0,2} (?:اللاب|اللابتوب|الكمبيوتر|الجهاز|الموبايل|التليفون|الماستر|الانوار|النور)(?: |$)")

    private val PRICE = Regex("(?:^|\\s)(?:و?بكام|و?سعر|و?سعره|و?سعرها|و?تمن|و?تمنه|و?ب كام)(?: |$)")
    private val STOCK = Regex("(?:^|\\s)(?:(?:و?عندنا|و?فاضل|و?باقي|و?موجود)(?: \\S+){0,1} (?:كام|منه|منها|ايه)|(?:و?عندنا|و?في|و?فيه) (?:كام )?(?:علبه|علب|شريط|ازازه))(?: |$)")
    // words that make it more than a price on the shelf: an account, money, a purchase, a change, a period, several things
    private val MORE = Regex("(?:^|\\s)(?:و|ال|وال|ل|لل|ب|بال)?(?:حساب\\S*|عميل|عملاء|مورد|موردين|شركه|شركات|مخزن|اشتر\\S*|بنشتر\\S*|بنجيب\\S*|جبنا\\S*|جايب\\S*|شرا\\S*|تكلفه|تكلفته|خصم|خصمه|هامش|كسب\\S*|ربح\\S*|مكسب\\S*|" +
        "مبيعات|باع|بيع|بعنا|بيعنا|اتباع|مسحوبات|مصروف\\S*|فاتوره|فواتير|دفع\\S*|سجل\\S*|غير|غيرلي|عدل|عدلي|خلي|خليه|ارفع|نزل|زود|ضيف\\S*|شيل|احسب|قارن|اكتر|اقل|اغلي|ارخص|اصناف|الاصناف|كل|كام واحد|بديل\\S*|بدايل|شبه|امبارح|الشهر|السنه|الاسبوع|ليه|ازاي|قبل|كان|كانت|بقي|هيبقي|صلاحيه|اكسباير)(?: |$)")

    fun way(said: String): Way {
        var t = plain(said)
        t = POLITE.replace(t, "")
        if (t.isEmpty()) return Way.PAGE
        if (CALL.containsMatchIn(t) || ALARM.containsMatchIn(t) || REMIND.containsMatchIn(t) || OPEN.containsMatchIn(t) || READ.containsMatchIn(t) || DEVICE.containsMatchIn(t)) return Way.PHONE
        if (LOOK.containsMatchIn(t) && t.split(' ').size <= 7) return Way.PHONE
        if (t.split(' ').size <= 8 && (PRICE.containsMatchIn(t) || STOCK.containsMatchIn(t)) && !MORE.containsMatchIn(t)) return Way.QUICK
        return Way.PAGE
    }
}
