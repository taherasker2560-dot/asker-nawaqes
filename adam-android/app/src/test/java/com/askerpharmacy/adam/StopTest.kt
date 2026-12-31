package com.askerpharmacy.adam

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** «وقف» and the like stop Adam; a request that only begins with such a word does not. The same sentences are in tests/asker-adam.cjs. */
class StopTest {
    @Test fun stops() {
        for (s in listOf("وقف", "اسكت", "اقفل", "اقفل يا آدم", "وقف يا آدم.", "انا عايزك توقف آدم", "أنا عايزك توقف يا آدم", "عاوزك تسكت", "وقف الكلام بقى", "آدم، اسكت!",
            "يا آدم وقف", "خلاص اسكت", "اسكت شوية", "وقف وقف", "ستوب", "stop", "لا لا وقف", "ممكن تسكت لو سمحت")) assertTrue(s, Stop.now(s))
    }

    @Test fun requestsAreNotStops() {
        for (s in listOf("وقف آجل محمد", "اقفل اللاب", "اقفل النور", "وقف التنبيه بتاع البيع", "هو الصنف ده وقف", "عندنا كام منه", "خلاص", "بس", "انا عايز اقفل اليوم", "", "آدم"))
            assertFalse(s, Stop.now(s))
    }

    @Test fun enough() {
        for (s in listOf("بس", "كفاية", "بس كده", "كفاية يا آدم", "بس بقى")) assertTrue(s, Stop.enough(s))
        for (s in listOf("بس عايز اعرف السعر", "كفاية علبتين", "")) assertFalse(s, Stop.enough(s))
    }
}
