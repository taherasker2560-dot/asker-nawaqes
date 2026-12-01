package com.askerpharmacy.work

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlainTest {
    @Test
    fun alertIsCleaned() {
        val a = Plain.alert(mapOf("id" to "12x", "title" to " صور مطلوبة ", "body" to "أصناف جديدة محتاجة صور: 3", "say" to "فيه صور مطلوبة جديدة", "tab" to "photos", "view" to ""))!!
        assertEquals("12", a.id)
        assertEquals("صور مطلوبة", a.title)
        assertEquals("photos", a.tab)
        assertEquals("فيه صور مطلوبة جديدة", a.say)
        assertNull("no title = not ours", Plain.alert(mapOf("body" to "x")))
        val odd = Plain.alert(mapOf("title" to "t".repeat(300), "tab" to "../x", "view" to "Expired"))!!
        assertEquals(80, odd.title.length)
        assertEquals("", odd.tab)
        assertEquals("", odd.view)
    }

    @Test
    fun tapOpensTheSection() {
        assertEquals(Plain.SYSTEM, Plain.openUrl("", "expired"))
        assertEquals(Plain.SYSTEM + "?tab=photos", Plain.openUrl("photos", ""))
        assertEquals(Plain.SYSTEM + "?tab=expiry&view=expired", Plain.openUrl("expiry", "expired"))
    }

    @Test
    fun joinLink() {
        val c = "0123456789abcdef0123456789abcdef"
        assertEquals(c, Plain.pairCode("askerwork://pair?c=$c"))
        assertEquals(c, Plain.pairCode("askerwork://pair/?x=1&c=$c#end"))
        assertNull(Plain.pairCode("askerwork://pair?c=XYZ"))
        assertNull(Plain.pairCode("askerwork://pair?c=${c}00"))
        assertNull(Plain.pairCode("https://evil.example/?c=$c"))
        assertNull(Plain.pairCode(null))
    }

    @Test
    fun bodiesAreSafeJson() {
        assertEquals("{\"action\":\"pair\",\"code\":\"ab\",\"token\":\"t\\\"k\",\"version\":\"1.0\"}", Plain.pairBody("ab", "t\"k", "1.0"))
        assertEquals("{\"action\":\"token\",\"device\":\"d\",\"secret\":\"s\",\"token\":\"a b\",\"version\":\"1.0\"}", Plain.tokenBody("d", "s", "a\nb", "1.0"))
    }

    @Test
    fun answersAndUpdates() {
        val j = "{\"ok\":true,\"device\":\"9f1c\",\"secret\":\"s\\\"x\",\"name\":\"سارة\"}"
        assertEquals("true", Plain.field(j, "ok"))
        assertEquals("9f1c", Plain.field(j, "device"))
        assertEquals("s\"x", Plain.field(j, "secret"))
        assertEquals("سارة", Plain.field(j, "name"))
        assertNull(Plain.field(j, "error"))
        assertEquals(3, Plain.latestCode("{\"code\":3,\"name\":\"1.2\"}"))
        assertNull(Plain.latestCode("<html>"))
        assertEquals(Plain.pairError("code"), Plain.pairError("code"))
    }
}
