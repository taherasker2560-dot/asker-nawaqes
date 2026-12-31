package com.askerpharmacy.adam

import kotlin.math.max

/**
 * Which 20 ms of the microphone are a voice worth listening to. While Adam speaks, his own voice comes back into the microphone.
 *
 * Until 2026-12-31 the level of that echo was learnt from nothing at the start of every answer (an average that rises slowly), so the first
 * half second of each answer passed as «somebody talks over Adam»: he cut himself, and answered his own words as a new
 * question, again and again. Now the first 0.8 s of an answer is only for learning how loud he comes back, and what is kept is the PEAK of it.
 * Tried on 34 recordings of his voice (404 s): the old gate cut him in 32 of them, this one opens about twice a minute, and what it opens is
 * then compared with his words on the server before anything stops. A voice 8 dB over the echo is caught 8 times in 10, at 12 dB nearly always.
 * No Android in this file: EchoGateTest runs on the build machine.
 */
class EchoGate {
    companion object {
        const val FRAME_MS = 20
        private const val LEARN = 40        // frames of his sound at the start of an answer: 0.8 s
        private const val OVER_NEED = 10    // over Adam: 200 ms of the last 500 are clearly louder than his echo
        private const val OVER_WINDOW = 25
        private const val NEED = 3          // otherwise 60 ms of the last 100
        private const val WINDOW = 5
        private const val NONE = -200.0
    }

    /** The room's own noise: follows a quieter room at once, a louder one slowly (a voice does not raise it). */
    var floorDb = -60.0
        private set
    /** How loud Adam's own voice comes back. */
    var echoDb = NONE
        private set
    private var learnt = 0
    private var wasSpeaking = false
    private val history = BooleanArray(OVER_WINDOW)
    private var next = 0

    /** One frame of [db]: is it a voice? [open] = a sentence is being kept already; [muted] = Adam's beep, or just after he stopped. */
    fun loud(db: Double, speaking: Boolean, open: Boolean, muted: Boolean): Boolean {
        if (speaking && !wasSpeaking) { learnt = 0; echoDb = NONE }
        wasSpeaking = speaking
        if (!open && !muted) {
            if (!speaking) floorDb = if (db < floorDb) floorDb * 0.8 + db * 0.2 else minOf(floorDb + 0.03, -20.0)
            else if (db > floorDb + 8) {
                learnt++
                echoDb = when {
                    echoDb == NONE -> db
                    db > echoDb -> echoDb + (db - echoDb) * (if (learnt <= LEARN) 0.5 else 0.08)
                    else -> echoDb - 0.06
                }
            }
        }
        val bar = if (!speaking) floorDb + 10 else if (learnt < LEARN) Double.MAX_VALUE else max(floorDb + 12, echoDb + 2)
        // his voice through the call microphone is VERY quiet on this phone (about -55 dBFS, its noise handling leaves digital silence
        // around it): a bar of -58 cut every sentence into pieces of 0.3 s (11-17); anything above -80 and above the room's noise counts
        val yes = !muted && db > bar && db > -80
        history[next] = yes; next = (next + 1) % history.size
        return yes
    }

    private fun last(window: Int): Int { var c = 0; for (k in 1..window) if (history[(next - k + history.size) % history.size]) c++; return c }

    /** A sentence begins now. */
    fun begins(speaking: Boolean): Boolean = if (speaking) last(OVER_WINDOW) >= OVER_NEED else last(WINDOW) >= NEED

    /** How much voice there was already when it began (ms). */
    fun voicedMs(speaking: Boolean): Int = (if (speaking) OVER_NEED else NEED) * FRAME_MS

    /** A sentence ended: the next one is judged afresh. */
    fun reset() { java.util.Arrays.fill(history, false) }
}
