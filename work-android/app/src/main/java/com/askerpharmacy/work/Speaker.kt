package com.askerpharmacy.work

import android.content.Context
import android.media.AudioAttributes
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Says one sentence with the phone's own voice (Arabic when the phone has it) and waits until it is said, at most [waitMs].
 * Never call it on the main thread: the engine answers there. The sound goes on the assistant stream (the media volume), so a phone
 * on «silent» for calls still says it; the media volume itself is the user's.
 */
object Speaker {
    fun say(ctx: Context, text: String, waitMs: Long = 15000): Boolean {
        if (text.isBlank()) return false
        val done = CountDownLatch(1)
        var spoke = false
        val holder = arrayOfNulls<TextToSpeech>(1)
        Log.i("WorkSpeak", "start")
        holder[0] = TextToSpeech(ctx.applicationContext) { status ->
            val t = holder[0]
            if (status != TextToSpeech.SUCCESS || t == null) {
                Log.w("WorkSpeak", "engine did not start: $status")
                done.countDown()
                return@TextToSpeech
            }
            val eg = Locale("ar", "EG")
            when {
                t.isLanguageAvailable(eg) >= TextToSpeech.LANG_AVAILABLE -> t.language = eg
                t.isLanguageAvailable(Locale("ar")) >= TextToSpeech.LANG_AVAILABLE -> t.language = Locale("ar")
                else -> Log.w("WorkSpeak", "no Arabic voice on this phone")
            }
            t.setSpeechRate(0.8f)
            t.setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build())
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) { spoke = true; done.countDown() }
                @Deprecated("old engines") override fun onError(id: String?) { done.countDown() }
                override fun onError(id: String?, code: Int) { done.countDown() }
            })
            if (t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "work") != TextToSpeech.SUCCESS) done.countDown()
        }
        try { done.await(waitMs, TimeUnit.MILLISECONDS) } catch (e: InterruptedException) { /* end */ }
        try { holder[0]?.shutdown() } catch (e: Exception) { /* gone */ }
        Log.i("WorkSpeak", if (spoke) "spoke" else "not spoken")
        return spoke
    }
}
