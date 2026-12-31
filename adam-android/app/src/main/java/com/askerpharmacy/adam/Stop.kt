package com.askerpharmacy.adam

import java.text.Normalizer
import java.util.Locale

/**
 * «وقف / اسكت / اقفل / بس»: Adam is quiet at once (owner 2026-12-31: «انا عايزك توقف ادم … وما هوش فاهمني»). The whole sentence is the
 * order: «وقف آجل فلان» and «اقفل اللاب» are requests, not this. The server knows the same line (asker-adam, STOP_SAID) and says it with
 * what it heard; this copy is for when the phone's own speech engine is used. tests/asker-adam.cjs checks that the two lines are the same.
 * No Android in this file: StopTest runs on the build machine.
 */
object Stop {
    const val STOP_SAID = "^(?:(?:لا|طيب|خلاص|يا عم|يا ابني) )*(?:يا )?(?:ادم )?(?:انا )?(?:(?:عايزك|عاوزك|ممكن) )?(?:يا )?(?:ادم )?(?:انك )?(?:ت?(?:وقف|قفل|سكت|بطل)|اقف|اقفل|اسكت|اخرس|هس|سكوت|ستوب|stop)(?: (?:وقف|اقف|اقفل|اسكت|بطل|يا ادم|ادم|يا عم|يا ابني|نفسك|كلام|الكلام|رغي|خالص|بقي|كده|دلوقتي|شويه|لو سمحت|خلاص|عني))*$"
    private val STOP = Regex(STOP_SAID)
    private val ENOUGH = Regex("^(?:بس|كفايه)(?: (?:بس|كفايه|يا ادم|ادم|كده|بقي|كلام|خلاص))*$")

    private fun plain(s: String): String = Normalizer.normalize(s.lowercase(Locale.ROOT), Normalizer.Form.NFKC)
        .replace(Regex("[\\u064B-\\u0652\\u0640]"), "")
        .replace(Regex("[أإآٱ]"), "ا").replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
        .replace(Regex("[^\\p{L}\\p{Nd} ]"), " ").replace(Regex("\\s+"), " ").trim()

    /** «وقف» and the like. */
    fun now(said: String): Boolean = STOP.matches(plain(said))
    /** «بس / كفاية»: quiet too, but in the middle of a list it only means the list is finished. */
    fun enough(said: String): Boolean = ENOUGH.matches(plain(said))
}
