package com.askerpharmacy.adam

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The ear while Adam speaks: his own voice never opens a sentence at the start of an answer (2026-12-31), a voice over him does. */
class EchoGateTest {
    // seven seconds of Adam's own voice as it comes back into a microphone: the loudness (dBFS) of each 20 ms
    private val adam = intArrayOf(
        -51, -89, -89, -89, -89, -89, -89, -89, -89, -90, -87, -54, -61, -49, -45, -44, -47, -68, -88, -89, -58, -48, -46, -47, -48, -47, -46, -47, -46, -45, -47, -49, -49, -49, -53,
        -55, -60, -65, -64, -65, -68, -60, -54, -53, -53, -62, -65, -68, -77, -79, -77, -86, -89, -90, -89, -88, -85, -87, -86, -84, -85, -85, -86, -86, -86, -87, -87, -86, -87, -88,
        -88, -87, -88, -89, -87, -90, -88, -90, -62, -52, -45, -43, -45, -46, -45, -44, -46, -45, -45, -46, -46, -45, -43, -42, -41, -42, -45, -59, -80, -87, -64, -73, -53, -47, -53,
        -57, -53, -59, -53, -52, -58, -72, -69, -59, -63, -65, -63, -51, -53, -60, -62, -65, -70, -77, -57, -49, -48, -54, -61, -55, -58, -59, -50, -49, -51, -60, -80, -89, -88, -83,
        -72, -75, -88, -89, -82, -83, -81, -80, -79, -79, -80, -80, -80, -81, -82, -83, -85, -84, -86, -87, -88, -88, -58, -51, -48, -50, -48, -47, -46, -46, -50, -57, -62, -61, -63,
        -52, -49, -49, -50, -51, -60, -87, -89, -58, -46, -46, -45, -48, -50, -45, -45, -47, -54, -79, -88, -65, -74, -50, -48, -49, -54, -58, -55, -57, -58, -66, -58, -50, -48, -47,
        -47, -47, -49, -59, -71, -71, -74, -75, -72, -71, -47, -47, -51, -52, -50, -52, -59, -64, -62, -64, -58, -56, -62, -82, -78, -60, -51, -50, -54, -51, -51, -50, -51, -51, -52,
        -54, -53, -52, -52, -51, -49, -53, -64, -57, -61, -72, -90, -89, -59, -53, -56, -60, -61, -65, -71, -81, -86, -88, -88, -88, -88, -89, -89, -89, -89, -89, -85, -57, -54, -55,
        -57, -58, -48, -47, -48, -51, -50, -48, -49, -48, -49, -51, -55, -57, -62, -52, -46, -45, -46, -46, -46, -49, -50, -51, -57, -58, -59, -52, -47, -48, -54, -72, -86, -89, -64,
        -53, -61, -88, -89, -71, -70, -53, -68, -48, -45, -45, -47, -49, -50, -53, -55, -58, -58, -60, -63, -72, -84, -87, -86, -56, -53, -52, -52, -52, -53, -48, -47, -49, -57, -67,
    ).map { it.toDouble() }

    /** The frames at which a sentence begins, over [frames] of Adam speaking after two quiet seconds. */
    private fun begins(frames: List<Double>, gate: EchoGate = EchoGate()): List<Int> {
        val out = ArrayList<Int>()
        repeat(100) { gate.loud(-75.0, speaking = false, open = false, muted = false) }
        var open = 0
        frames.forEachIndexed { i, db ->
            val loud = gate.loud(db, speaking = true, open = open > 0, muted = false)
            if (open > 0) { open = if (loud) 25 else open - 1; if (open == 0) gate.reset() }
            else if (gate.begins(true)) { out.add(i); open = 25 }
        }
        return out
    }

    @Test fun hisOwnVoiceDoesNotCutHim() = assertEquals(emptyList<Int>(), begins(adam))

    // (very loud, a frame or two of it passes now and then; the server then sees that the words are his own)
    @Test fun norAtOtherLoudness() { for (d in listOf(-25, -15, -5, 5, 15)) assertEquals("at $d dB", emptyList<Int>(), begins(adam.map { it + d })) }

    @Test fun answerAfterAnswer() { val g = EchoGate(); repeat(4) { assertEquals(emptyList<Int>(), begins(adam, g)) } }

    @Test fun aVoiceOverHimIsHeard() {
        // «وقف»: 0.4 s, 12 dB over the loudest of the echo, two seconds into the answer
        val top = adam.max()
        val both = adam.mapIndexed { i, db -> if (i in 110..129) maxOf(db, top + 12) else db }
        val b = begins(both)
        assertEquals(1, b.size); assertTrue("heard within 0.3 s, was " + b[0], b[0] in 110..124)
    }

    @Test fun aQuietRoomHearsHimAtOnce() {
        val g = EchoGate()
        repeat(100) { g.loud(-90.0, speaking = false, open = false, muted = false) }
        repeat(2) { g.loud(-55.0, speaking = false, open = false, muted = false); assertTrue(!g.begins(false)) }
        g.loud(-55.0, speaking = false, open = false, muted = false); assertTrue(g.begins(false))
    }

    @Test fun theBeepIsNotAVoice() {
        val g = EchoGate()
        repeat(100) { g.loud(-90.0, speaking = false, open = false, muted = false) }
        repeat(20) { assertTrue(!g.loud(-20.0, speaking = false, open = false, muted = true)) }
        assertTrue(!g.begins(false))
    }
}
