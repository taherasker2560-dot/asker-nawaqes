package com.askerpharmacy.adam

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.speech.SpeechRecognizer
import org.json.JSONObject
import java.io.File
import java.text.Normalizer
import java.util.Locale

/**
 * «آدم 3» (2026-11-17): ONE ear always on (Ear), his voiceprint (Voiceprint), his sentences heard by the server (Api.hear); see the
 * «آدم 3» part below. Before that (still true): a foreground service with the fixed notification «● آدم صاحي». It listens for the word offline,
 * hears the request (Listener), puts it in the bot's queue (Api), speaks the laptop's answer (Speaker), does the phone's part of it
 * (Actions) and keeps the conversation (a follow-up within 10 minutes is the same conversation on the laptop).
 * A reply that sends or calls asks first: it is read out and only his spoken «أيوه» goes back to the server (the laptop cannot do it
 * without that answer; see the migration). Everything runs on the main thread; the network on short background threads.
 * Since 2027-01-02 the conversation itself is the system's own («كلّمني», TalkPage.kt): Adam is its ear and its voice. What is the phone's
 * (a call, an alarm, a page) and a price stay quick here (Router.kt); the old way answers while he has not signed in there.
 */
class AdamService : Service() {
    companion object {
        const val ACTION_ASK_AGAIN = "com.askerpharmacy.adam.ASK_AGAIN"
        const val ACTION_TEXT = "com.askerpharmacy.adam.TEXT"
        const val ACTION_STOP = "com.askerpharmacy.adam.STOP_SERVICE"
        const val ACTION_VOICE = "com.askerpharmacy.adam.VOICE"      // the chosen voice / pitch / speed changed
        const val ACTION_VOICES = "com.askerpharmacy.adam.VOICES"    // write the Arabic voices of the phone to files/voices.txt
        const val ACTION_SAY = "com.askerpharmacy.adam.SAY"          // say a sentence in the current voice (to try a voice)
        const val ACTION_STOP_WALK = "com.askerpharmacy.adam.STOP_WALK" // «وقّف» on the notification while a list is read
        const val ACTION_ENROLL = "com.askerpharmacy.adam.ENROLL"    // «آدم 3»: record his voiceprint (8 sentences he repeats)
        const val ACTION_FEED = "com.askerpharmacy.adam.FEED"        // a test over adb: a WAV file handled as if he had just said it
        const val CH_LISTEN = "adam_listen"
        const val CH_RESULT = "adam_result"
        const val ID_LISTEN = 1
        const val ID_RESULT = 2
        const val ID_SIGN = 3
        private const val CONVO_MS = 10 * 60 * 1000L
        private const val POLL_MAX_MS = 3 * 3600 * 1000L
        private const val THINK_MS = 90 * 1000L          // the laptop's answer normally comes in 1-30 s
        private const val STUCK_MS = 8 * 60 * 1000L      // the voice and the listening have their own limits; this is the last net
        private const val WAKE_RENEW_MS = 10 * 60 * 1000L
        private const val PAGE_THINK_MS = 400 * 1000L
        private const val MAYBE = "المحادثة وقفت في نص التنفيذ. ممكن العملية تكون اتنفذت، بُص عليها قبل ما تعيدها"

        @Volatile
        var running = false
        /** The system's conversation is going on now (TalkPage): the page is not thrown away with its screen. */
        @Volatile
        var pageBusy = false
            private set

        fun start(ctx: Context) {
            ctx.startForegroundService(Intent(ctx, AdamService::class.java))
        }

        private val YES = setOf("ايوه", "ايوة", "ايوا", "اه", "ااه", "نعم", "تمام", "ماشي", "اوكي", "اوكيه", "يلا", "اعمل", "اكيد", "طبعا", "موافق", "ابعت", "كمل", "اتفضل", "ok", "okay", "yes")
        private val NO = setOf("لا", "لأ", "لاء", "بلاش", "الغي", "الغيه", "لغي", "وقف", "اقف", "اقفل", "اسكت", "ماتعملش", "متعملش", "مش", "no")

        private fun fold(s: String): String = Normalizer.normalize(s.lowercase(Locale.ROOT), Normalizer.Form.NFKC)
            .replace(Regex("[\\u064B-\\u0652\\u0640]"), "")
            .replace(Regex("[أإآٱ]"), "ا").replace('ى', 'ي').replace('ة', 'ه')

        private val DICTATION = Regex("^(سجل|سجللي|بيع|بيعه|فاتوره|اكتب|اكتبلي|مرتجع|طلبيه|اطلب|ضيف|جرد|دخل|اعمل فاتوره|اعمل بيعه)(\\s|$)")
        /** A request that lists things (a sale, an invoice, an order, a count): he gets time to say all of them. */
        fun isDictation(said: String): Boolean = DICTATION.containsMatchIn(fold(said).trim())

        private val DONE = Regex("\\s*(خلاص|بس كده|بس كدا|كده تمام|كدا تمام|خلصت|انتهيت)\\s*$")
        private val ENROLL_WORDS = Regex("(سجل\\S*\\s+(بصمتي|بصمه صوتي|البصمه|بصمه)|بصمه صوتي|بصمتي)")
        /** The words without a «خلاص» at their end, and whether it was there. */
        fun stripDone(said: String): Pair<String, Boolean> {
            val t = said.trim()
            val f = fold(t)
            val m = DONE.find(f) ?: return Pair(t, false)
            // the same number of characters is cut from the original (fold only removes marks, so cut by the folded tail's words)
            val tailWords = m.value.trim().split(Regex("\\s+")).size
            val words = t.split(Regex("\\s+"))
            return Pair(words.dropLast(tailWords).joinToString(" "), true)
        }

        /** «أيوه» = 1, «لا» = -1, anything else = 0 (Arabic spelling variants folded). */
        fun classify(said: String): Int {
            val t = Normalizer.normalize(said.lowercase(Locale.ROOT), Normalizer.Form.NFKC)
                .replace(Regex("[\\u064B-\\u0652\\u0640]"), "")
                .replace(Regex("[أإآٱ]"), "ا").replace('ى', 'ي').replace('ة', 'ه')
            val words = t.split(Regex("[^\\p{L}]+")).filter { it.isNotEmpty() }
            val no = words.any { it in NO }
            val yes = words.any { it in YES }
            return if (no) -1 else if (yes) 1 else 0
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private lateinit var ear: Ear
    private var modelsReady = false
    private lateinit var listener: Listener
    private lateinit var speaker: Speaker
    private var wl: PowerManager.WakeLock? = null
    private var state = "starting"
    private var convo = newConvo()
    private var lastUse = 0L
    private var current = 0L          // the request being waited for
    private var pendingConfirm = 0L   // the request whose proposal he is answering
    private var askedConfirmAgain = false
    private var wakes = 0
    private var lastHeard = ""
    private var lastReply = ""
    @Volatile
    private var alive = true

    private fun newConvo(): String = "c" + java.lang.Long.toString(System.nanoTime(), 36) + java.lang.Long.toString((Math.random() * 1e9).toLong(), 36)

    private fun log(m: String) {
        try {
            val f = File(filesDir, "adam.log")
            if (f.length() > 200_000) f.delete()
            f.appendText(java.text.SimpleDateFormat("MM-dd HH:mm:ss", Locale.US).format(java.util.Date()) + "  " + m + "\n")
        } catch (e: Throwable) { }
    }

    private fun writeStatus() {
        try {
            val o = JSONObject()
                .put("state", state).put("wake_ready", modelsReady).put("voice_ready", speaker.isReady)
                .put("recognizer", listener.available()).put("wakes", wakes).put("heard", lastHeard).put("reply", lastReply)
                .put("convo", convo).put("config", Config.ready(this)).put("at", System.currentTimeMillis())
                .put("ear", JSONObject().put("on", ear.running).put("floor_db", Math.round(ear.floorDb)).put("echo_canceller", ear.echoOn)
                    .put("speaker_model", Models.speaker != null))
                .put("voiceprint", Voiceprint.describe())
                .put("page", page.state).put("paged", paged)
            File(filesDir, "status.json").writeText(o.toString())
        } catch (e: Throwable) { }
    }

    private fun setState(s: String, note: String? = null) {
        state = s
        stateAt = System.currentTimeMillis()
        notifyListening(note ?: (if (s == "speaking") "بيرد عليك…" else null))
        writeStatus()
    }

    // ---------- the guard: Adam never stays deaf ----------
    // Owner 2026-11-15: «يا عم انا بنادي عليه ما بيردش عليا». While Adam speaks, thinks or listens to a request, the word «آدم» is
    // not listened for; if one of those never ends (the voice, the speech engine or the laptop stuck) he would be deaf for ever.
    // Every 15 s: listening for the word died (the mic was taken) → started again; renewed every 10 min while nothing happens;
    // any other state much longer than it can take → back to waiting for «آدم».
    private var stateAt = 0L

    private fun guard() {
        if (!alive) return
        try {
            val now = System.currentTimeMillis()
            val age = now - stateAt
            when (state) {
                // «آدم 3»: the ear stopped, hears nothing but zeros (another app took the microphone) or is old: started again
                "idle" -> if (modelsReady && !ear.inSentence && (!ear.running || now - ear.lastFrameAt > 5000 || ear.silencedMs > 20_000 || now - ear.startedAt > WAKE_RENEW_MS)) {
                    if (!ear.running || now - ear.lastFrameAt > 5000) log("guard: the ear had stopped, starting it again")
                    else if (ear.silencedMs > 20_000) log("guard: the microphone gives only silence (another app?), starting the ear again")
                    if (!ear.start()) log("guard: the ear did not start, again in 15 s")
                }
                // the laptop is slow: he is told, and the answer is still spoken when it comes (poll goes on, as when the laptop is off)
                "thinking" -> if (paged) {
                    // the page waits for the brain by itself (6 minutes) and says so; this is the last net
                    if (age > PAGE_THINK_MS) { log("guard: the page has no answer"); saySimple(if (pageDoes) MAYBE else "اتأخرت، جرّب تاني بعد شوية") }
                } else if (age > THINK_MS) {
                    log("guard: no answer in ${age / 1000} s, waiting for it quietly")
                    current = 0
                    saySimple("لسه بيدوّر، هقولك أول ما يخلص")
                } else Unit
                "speaking", "listening", "confirm" -> if (paged && state == "speaking" && !speaker.talking && now - saidAt > 15_000) {
                    log("guard: the page went quiet")
                    goIdle()
                } else if (age > STUCK_MS) {
                    log("guard: stuck in $state for ${age / 1000} s, back to waiting")
                    walk = null; current = 0; pendingConfirm = 0
                    try { speaker.stop() } catch (e: Throwable) { }
                    try { cancelHear() } catch (e: Throwable) { }
                    enrolling = null
                    goIdle()
                }
            }
            page.tick(paged)
        } catch (e: Throwable) { log("guard: " + e.message) }
        main.postDelayed({ guard() }, 15_000)
    }

    // ---------- the service ----------
    override fun onCreate() {
        super.onCreate()
        running = true
        createChannels()
        try {
            val n = listeningNotification("بيجهّز…")
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID_LISTEN, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
            else startForeground(ID_LISTEN, n)
        } catch (e: Throwable) {
            log("cannot start in the foreground: " + e.message)
            notifyOpenApp("آدم مش قادر يشتغل. افتح التطبيق مرة.")
            stopSelf()
            return
        }
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "adam:listen").apply { setReferenceCounted(false); acquire() }
        speaker = Speaker(this, main) { log(it) }
        listener = Listener(this, main) { log(it) }
        Voiceprint.load(this)
        ear = Ear(main, { log(it) }, { speaker.sounding }, { onSegment(it) }, { id, v -> onBargeIn(id, v) }, { id, pcm -> onLongOver(id, pcm) })
        ear.ctxDir = filesDir
        page = TalkPage.get(this)
        page.host = talk
        Thread {
            val ok = Models.prepare(this) { log(it) }
            main.post {
                if (!alive) return@post
                if (ok) {
                    modelsReady = true
                    if (!ear.start()) log("the ear did not start; the guard tries again")
                    goIdle()
                    // started by the side key / the tile before the models were ready: the conversation starts now
                    if (askWhenReady) { askWhenReady = false; byHand = true; startConvo() }
                } else setState("no-model", "نموذج الكلمة ما اشتغلش")
            }
        }.start()
        main.postDelayed({ guard() }, 15_000)
        log("service created")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!::ear.isInitialized) return START_NOT_STICKY
        when (intent?.action) {
            ACTION_STOP -> { stopSelf(); return START_NOT_STICKY }
            ACTION_VOICE -> speaker.apply()
            ACTION_VOICES -> try { File(filesDir, "voices.txt").writeText(speaker.describeVoices()) } catch (e: Throwable) { log("voices: " + e.message) }
            ACTION_SAY -> {
                val t = intent.getStringExtra("text")?.trim() ?: ""
                if (t.isNotEmpty() && modelsReady) {
                    notices.add(t); while (notices.size > 5) notices.removeAt(0)
                    nextNotice()
                }
            }
            // «اسأل» on the notification: also cuts a list that is being read
            // also the side key («اسأل آدم», ListenActivity) and the tile: a conversation starts at once, without the word
            ACTION_ASK_AGAIN -> if (!modelsReady) askWhenReady = true
                else if (paged && enrolling == null) pageAgain()
                else { walk = null; enrolling = null; speaker.stop(); cancelHear(); byHand = true; startConvo() }
            ACTION_STOP_WALK -> hush("from the notification")
            ACTION_TEXT -> {
                val t = intent.getStringExtra("text")?.trim() ?: ""
                // idle=1 over adb: as if he had said a «لي» command without the name
                val w = want
                // written while his next sentence is waited for: it is that sentence
                if (t.isNotEmpty() && modelsReady && paged && w != null && !w.busy) { want = null; wordsOver = false; w.onText(t) }
                else if (t.isNotEmpty() && modelsReady) { speaker.stop(); cancelHear(); byHand = true; handleText(t, intent.getStringExtra("idle") == "1") }
            }
            ACTION_ENROLL -> if (modelsReady) startEnroll()
            ACTION_FEED -> {
                val f = File(filesDir, intent.getStringExtra("file")?.replace(Regex("[^A-Za-z0-9_.\\-]"), "") ?: "test.wav")
                val pcm = try { Audio.readWav(f.readBytes()) } catch (e: Throwable) { null }
                if (pcm == null) log("feed: no 16-bit WAV at " + f.name)
                else if (intent.getStringExtra("diag") == "1") ear.diagnose(pcm)
                else { log("feed: " + f.name + " " + (pcm.size * 1000 / Ear.RATE) + " ms"); ear.inject(pcm) }
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        alive = false
        running = false
        if (::page.isInitialized) { leavePage(); page.host = null }
        try { ear.shutdown() } catch (e: Throwable) { }
        try { listener.drop() } catch (e: Throwable) { }
        try { speaker.shutdown() } catch (e: Throwable) { }
        try { wl?.release() } catch (e: Throwable) { }
        main.removeCallbacksAndMessages(null)
        log("service destroyed")
        super.onDestroy()
    }

    // ---------- the conversation ----------
    /** Notices to be spoken, one after another. Nothing of his is cut by them, nor one by the other: each waits until Adam does nothing else. */
    private val notices = ArrayList<String>()
    private val noticeTick = Runnable { nextNotice() }
    private fun nextNotice() {
        main.removeCallbacks(noticeTick)
        if (!alive || notices.isEmpty()) return
        if (state == "idle" && !speaker.talking && !ear.inSentence) {
            val t = notices.removeAt(0)
            setState("speaking")
            speaker.say(t) { goIdle() }
        }
        if (notices.isNotEmpty()) main.postDelayed(noticeTick, 2000)
    }

    private fun goIdle() {
        askedConfirmAgain = false
        notHeardOnce = false
        collecting = false
        continuing = false
        errorTurns = 0
        dictation.setLength(0)
        walk = null
        leavePage()
        byHand = false
        if (inConvo) log("conversation ended after $replyCount answer(s)")
        inConvo = false; talkHistory.clear(); talkCtx = null; silentTurns = 0; replyCount = 0
        want = null; bargeSeg = 0
        ear.endMs = 800
        setState("idle")
        if (modelsReady && !ear.running && !ear.start()) log("the ear did not start; the guard tries again in 15 s")
    }

    // ---------- «آدم 3»: one ear, his voice only (owner 2026-11-17) ----------
    // «عايز يشتغل على بصمة صوتي انا بس … اكلمه يرد عليا، اكلمه يرد عليا، لو قطعته يسكت … فإما يبقى مربوط بـ«لي»، أو اقول له آدم».
    // The ear (Ear.kt) is always on and gives whole sentences with their voiceprint. While Adam waits:
    //   - «آدم» alone, heard on the phone: the conversation starts at once (as before);
    //   - with a voiceprint, any of HIS sentences goes to the server (hear, idle): «آدم + request» starts the conversation with it,
    //     a «… لي» command is done without a conversation, anything else (him talking to customers / staff) is ignored.
    // In a conversation / a «أيوه» question: hearNext waits for HIS next sentence (others' voices are skipped). While Adam speaks:
    // if HE talks over him, Adam stops at once and listens (onBargeIn). No voiceprint yet: only «آدم» works, and everyone is heard
    // in a conversation (as before) — nothing of the room goes to the server.
    private class Want(val seq: Int, val mode: String, val onText: (String) -> Unit, val onFail: (Int) -> Unit) { var busy = false }
    private var want: Want? = null
    private var wantSeq = 0
    private var bargeSeg = 0          // the sentence that cut Adam's speech: it is his next request
    private var idleBusy = false

    /** Waits for HIS next sentence: [onText] gets the words, [onFail] 6 = nothing said in [timeoutMs], 7 = nothing clear, 2 = no net. */
    private fun hearNext(mode: String, timeoutMs: Long, onText: (String) -> Unit, onFail: (Int) -> Unit, onReady: (() -> Unit)? = null) {
        if (!ear.running) {
            // the ear could not take the microphone: the phone's own speech engine, as before «آدم 3» (no voiceprint there)
            listener.listen(onText, onFail, onReady)
            return
        }
        val w = Want(++wantSeq, mode, onText, onFail)
        want = w
        onReady?.invoke()
        fun check() {
            if (want !== w || w.busy) return
            if (ear.inSentence) { main.postDelayed({ check() }, 500); return }   // he is still talking
            want = null
            w.onFail(SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
        }
        main.postDelayed({ check() }, timeoutMs)
    }

    private fun cancelHear() {
        want = null
        try { listener.cancel() } catch (e: Throwable) { }
    }

    private fun onSegment(s: Ear.Segment) {
        if (!alive) return
        val sc = Voiceprint.score(s.vector)
        // a sentence that began while Adam spoke: his own voice coming back, or somebody talking over him; the words tell which
        if (s.duringSpeech && s.id != bargeSeg) {
            if (enrolling == null && state != "idle" && mayBeStop(s, sc)) checkOver(s.id, s.pcm, sc, s)
            else log("echo of Adam's voice skipped (" + s.ms + " ms)")
            return
        }
        if (enrolling != null) { enrollSegment(s); return }
        if (state == "idle") { idleSegment(s, sc); return }
        val w = want
        // he talked over Adam and was faster than the page: kept until it listens (a moment)
        if (w == null && paged && s.id == bargeSeg && pagePhase != "think") {
            heldSeg = s; heldAt = System.currentTimeMillis()
            // the page does not listen now: «وقف» must still be heard in it
            main.postDelayed({ if (alive && heldSeg === s) { heldSeg = null; checkOver(s.id, s.pcm, sc, s) } }, 1200)
            return
        }
        if (w == null || w.busy) {
            // he is waiting for the answer: only «وقف» counts
            if (w == null && (state == "thinking" || state == "speaking") && s.ms < 5000 && mayBeStop(s, sc)) checkOver(s.id, s.pcm, sc, s)
            else log("a sentence while $state, skipped")
            return
        }
        val ok = Voiceprint.accepts(sc, s.ms)
        Voiceprint.note(sc, s.ms, ok, w.mode)
        if (!ok) { log("not his voice (%.2f under %.2f), still waiting".format(sc, Voiceprint.barFor(s.ms))); return }
        w.busy = true
        val over = s.duringSpeech || s.id == bargeSeg
        if (inConvo) Voiceprint.learn(this, s.vector, sc, s.ms)?.let { log(it) }
        val t0 = System.currentTimeMillis()
        // the sentence that cut Adam holds some of his voice too: its words are compared with his all the same
        val said = if (s.id == bargeSeg) speaker.saying else ""
        Thread {
            val r = Api.hear(this, s.pcm, "convo", sc, said)
            main.post {
                if (want !== w) return@post
                want = null
                if (r == null || !r.optBoolean("ok")) { log("hear failed"); w.onFail(SpeechRecognizer.ERROR_NETWORK); return@post }
                if (r.optBoolean("stop") || (r.optBoolean("enough") && !collecting)) { hush("he said so"); return@post }
                if (r.optBoolean("echo")) { log("it was Adam's own voice, still waiting"); w.onFail(SpeechRecognizer.ERROR_NO_MATCH); return@post }
                val t = r.optString("text").trim()
                log("heard in " + (System.currentTimeMillis() - t0) + " ms (" + s.ms + " ms of voice, print %.2f)".format(sc))
                wordsOver = over
                if (t.isEmpty()) w.onFail(SpeechRecognizer.ERROR_NO_MATCH) else w.onText(t)
            }
        }.start()
    }

    private fun idleSegment(s: Ear.Segment, sc: Float) {
        val ok = Voiceprint.accepts(sc, s.ms)
        // «آدم» alone, heard on the phone itself: at once, without the server
        if (s.wake && s.ms < 1800 && s.wakeConf >= Config.wakeConf(this)) {
            Voiceprint.note(sc, s.ms, ok, "adam")
            if (ok) { wakes++; log("wake (on the phone) conf %.2f, print %.2f".format(s.wakeConf, sc)); startConvo(); return }
            log("«آدم» in another voice (%.2f), ignored".format(sc)); return
        }
        if (!Voiceprint.enrolled) return       // no voiceprint yet: nothing of the room goes out
        Voiceprint.note(sc, s.ms, ok, "idle")
        if (!ok) return
        if (idleBusy) { log("a sentence skipped: the last one is still being heard"); return }
        idleBusy = true
        Thread {
            val r = Api.hear(this, s.pcm, "idle", sc)
            main.post {
                idleBusy = false
                if (!alive || state != "idle") return@post
                if (r == null || !r.optBoolean("ok")) { log("hear (idle) failed"); return@post }
                when (r.optString("to")) {
                    "name" -> { wakes++; log("called by name, print %.2f".format(sc)); startConvo(r.optString("rest").trim()) }
                    "command" -> {
                        log("«" + r.optString("verb") + " لي» command, print %.2f".format(sc))
                        val t = r.optString("text").trim()
                        if (t.isNotEmpty()) { beepShort(); handleText(t, true) }
                    }
                    else -> { }   // he was talking to someone else
                }
            }
        }.start()
    }

    /**
     * He talked over Adam: if it is his voice (his voiceprint), Adam stops at once and his sentence is the next request (or the answer Adam
     * waits for). Without a voiceprint a loud sound over Adam proves nothing: until 2026-12-31 it was taken as him, and it was mostly Adam's
     * own voice, so Adam cut himself and answered himself. The words decide then (checkOver).
     */
    private fun onBargeIn(id: Int, v: FloatArray?) {
        if (!alive || !speaker.talking || enrolling != null || state == "idle" || !Voiceprint.enrolled) return
        val sc = Voiceprint.score(v)
        // his voice is mixed with Adam's here, so the bar is a little lower than for a sentence alone
        val ok = sc > -2f && sc >= Voiceprint.barFor(800) - 0.05f
        Voiceprint.note(sc, 800, ok, "cut")
        if (!ok) { log("a voice over Adam's (%.2f), not his".format(sc)); return }
        log("he cut Adam's speech (print %.2f)".format(sc))
        bargeSeg = id
        cutTo()
    }

    // ---------- Adam does not hear himself, and is quiet when told (owner 2026-12-31: «انا عايزك توقف ادم … وما هوش فاهمني») ----------
    @Volatile
    private var epoch = 0                       // goes up with every «وقف»: an answer that was on its way is not spoken any more
    private val hushed = HashSet<Long>()        // the requests he silenced: their answers come as a notification only
    private var overId = 0                      // the sentence over Adam's voice whose words are being checked
    private var overWhole: Ear.Segment? = null  // it ended while its first part was being checked

    /** His voice; or too short, and too mixed with Adam's, for the voiceprint to say: «وقف» must not be lost for that (checkOver then looks for it only). */
    private fun mayBeStop(s: Ear.Segment, sc: Float) = s.ms < 3000 || s.vector == null || Voiceprint.accepts(sc, s.ms)

    /** A sentence over Adam's voice goes on and there is no voiceprint to tell whose it is: its first part is checked by the words. */
    private fun onLongOver(id: Int, pcm: ShortArray) {
        if (!alive || enrolling != null || state == "idle" || Voiceprint.enrolled || id == bargeSeg) return
        checkOver(id, pcm, -2f, null)
    }

    /**
     * Heard while Adam speaks or thinks: the server writes the words and compares them with what Adam is saying. His own voice: he goes on.
     * «وقف»: quiet. Somebody talking over his answer: he stops and it is the next request. [whole] = the sentence, when it is over.
     */
    private fun checkOver(id: Int, pcm: ShortArray, sc: Float, whole: Ear.Segment?) {
        if (overId != 0) { if (overId == id) overWhole = whole else log("a sentence over Adam skipped: the last one is still being checked"); return }
        overId = id; overWhole = null
        val onlyStop = Voiceprint.enrolled && !Voiceprint.accepts(sc, whole?.ms ?: 0)    // not surely his voice: it may only be «وقف»
        val e = epoch
        val said = speaker.saying
        speaker.duck(true)
        Thread {
            val r = Api.hear(this, pcm, "convo", sc, said)
            main.post {
                val rest = overWhole
                overId = 0; overWhole = null
                speaker.duck(false)
                if (!alive || e != epoch || enrolling != null || state == "idle") return@post
                val text = if (r != null && r.optBoolean("ok")) r.optString("text").trim() else ""
                when {
                    text.isEmpty() -> log("over Adam: nothing clear")
                    r!!.optBoolean("stop") || (r.optBoolean("enough") && !collecting && !onlyStop) -> hush("he said so")
                    r.optBoolean("echo") -> log("over Adam: his own voice, going on")
                    onlyStop || state == "thinking" -> log("over Adam: not «وقف», skipped")
                    else -> {
                        log("he talked over Adam (by the words)")
                        if (state == "speaking") cutTo()
                        // a word or two that are not clearly anything («اقفل» over his voice came back as a medicine's name): quiet, and listening
                        if (whole != null) { if (r.optBoolean("short")) log("over Adam: not clear, listening") else deliver(text) }
                        else { bargeSeg = id; if (rest != null) onSegment(rest) }
                    }
                }
            }
        }.start()
    }

    /** The words go to whoever waits for his next sentence. */
    private fun deliver(text: String) {
        val w = want
        if (w == null) { if (paged && pagePhase != "think") { heldText = text; heldAt = System.currentTimeMillis() }; return }
        if (w.busy) return
        want = null
        wordsOver = true
        w.onText(text)
    }

    /** «وقف / اسكت / اقفل»: quiet at once, in the middle of anything, back to waiting for «آدم». Nothing that waited for his «أيوه» is done. */
    private fun hush(why: String) {
        epoch++
        quietUntil = System.currentTimeMillis() + 1500
        log("quiet: $why")
        if (current != 0L) hushed.add(current)
        current = 0; pendingConfirm = 0; walk = null; enrolling = null
        speaker.stop()
        cancelHear()
        buzz()
        goIdle()
    }

    private fun cutTo() {
        speaker.stop()
        buzz()
        if (paged && pageEar == 0) {      // (the page waiting for his words = Adam was answering by himself, a price: he is listened to below)
            // the page's own sentence: it is told, and it listens (what he did not hear whole is read again before any «أيوه» counts)
            val n = pageSays
            pageSays = 0; saidAt = System.currentTimeMillis()
            if (n != 0 && pagePhase != "think") { page.cut(); return }
            if (n != 0) page.said(n, false)
            setState("thinking", "بيدوّر…")
            return
        }
        val w = walk
        when {
            w != null && w.optString("mode") == "pick" -> walkListen()
            w != null -> { walk = null; inConvo = true; beginRequestListening(quiet = true) }
            pendingConfirm != 0L -> listenConfirm()
            else -> { inConvo = true; beginRequestListening(quiet = true) }
        }
    }

    // ---------- his voiceprint (8 sentences he repeats after Adam) ----------
    // Started by «آدم، سجّل بصمتي», the notification's «سجّل بصمتي», or adb (ENROLL). Kept only on the phone (Voiceprint.kt).
    private val ENROLL_LINES = listOf(
        "آدم، بانادول اكسترا بكام؟", "اقرالي النواقص العامة", "بيع لي علبة كونجستال", "رصيد الدكتور كام؟",
        "افتحلي الطلبيات", "عندنا كام علبة أوجمنتين؟", "سجّل دفعة لفارما ألف جنيه", "خلاص يا آدم، شكرا",
    )
    private var enrolling: ArrayList<FloatArray>? = null
    private var enrollIdx = 0
    private var enrollTries = 0
    private var enrollSeq = 0

    private fun startEnroll() {
        if (Models.speaker == null) { saySimple("بصمة الصوت مش شغالة على الموبايل ده"); return }
        if (!ear.running) { saySimple("الميكروفون مش متاح دلوقتي، جرّب تاني"); return }
        speaker.stop(); cancelHear(); leavePage(); walk = null; inConvo = false; pendingConfirm = 0
        enrolling = ArrayList(); enrollIdx = 0; enrollTries = 0
        log("voiceprint: enrollment started")
        setState("speaking", "بصمة الصوت")
        speaker.say("هسجّل بصمة صوتك. هقول جملة، وبعد الصفارة قولها ورايا بصوتك العادي. ٨ جمل.") { enrollNext() }
    }

    private fun enrollNext() {
        val list = enrolling ?: return goIdle()
        if (enrollIdx >= ENROLL_LINES.size) return enrollFinish(list)
        setState("speaking", "بصمة الصوت " + (enrollIdx + 1) + " من " + ENROLL_LINES.size)
        speaker.say("قول: " + ENROLL_LINES[enrollIdx]) {
            if (enrolling == null || !alive) return@say
            setState("listening", "قول الجملة… " + (enrollIdx + 1) + " من " + ENROLL_LINES.size)
            ear.endMs = 1000
            readyCue(true)
            val my = ++enrollSeq
            main.postDelayed({ if (enrolling != null && my == enrollSeq && state == "listening") enrollMissed() }, 9000)
        }
    }

    private fun enrollSegment(s: Ear.Segment) {
        if (state != "listening") return
        val v = s.vector
        if (v == null) { log("voiceprint: no voiceprint from this sentence (" + s.voicedMs + " ms of voice), waiting"); return }
        if (s.voicedMs < 600) { log("voiceprint: a sentence too short (" + s.voicedMs + " ms of voice), waiting"); return }
        enrollSeq++
        enrolling?.add(v)
        log("voiceprint: sentence " + (enrollIdx + 1) + " (" + s.ms + " ms)")
        enrollIdx++; enrollTries = 0
        enrollNext()
    }

    private fun enrollMissed() {
        enrollTries++
        if (enrollTries >= 2) { enrollIdx++; enrollTries = 0 }
        enrollNext()
    }

    private fun enrollFinish(list: List<FloatArray>) {
        enrolling = null
        val r = Voiceprint.enroll(this, list)
        if (r == null) {
            log("voiceprint: not enough clear sentences (" + list.size + ")")
            saySimple("الصوت ماكانش واضح كفاية. قول «آدم، سجّل بصمتي» تاني في مكان هادي شوية")
            return
        }
        log("voiceprint: $r")
        saySimple("تمام، بصمتك اتسجلت. من دلوقتي هسمع صوتك انت بس، وتقدر تقول «آدم» أو أي أمر بـ«لي» زي «بيع لي» و«افتحلي». أول يومين بتعلّم صوتك أكتر.")
    }

    // ---------- «آدم 2»: a conversation (owner 2026-11-17: «ياخد ويدي معايا … مش صنم») ----------
    // Called once (the word, the side key, the tile, «اسأل»); after every answer Adam listens again by himself, until he says
    // «خلاص / شكرا / كده تمام», the server says end, or he says nothing twice. The fast brain on the server (Api.talk) answers first;
    // what it hands over (anything that records or sends) and anything it cannot answer goes to the laptop's queue as before.
    private var inConvo = false
    private val talkHistory = ArrayList<JSONObject>()
    private var talkCtx: JSONObject? = null
    private var silentTurns = 0
    private var replyCount = 0
    private var askWhenReady = false
    private val ENDS = Regex("^(خلاص|شكرا|شكراً|متشكر|متشكرين|كده تمام|تمام كده|مع السلامة|مع السلامه|سلام|لا خلاص|خلاص كده)( شكرا| يا آدم| يا ادم)?[.!؟]*$")

    private var errorTurns = 0
    // a sentence that stops on «و / يعني / بس / عشان / اللي …» is not finished: he paused to think («… اعرف فيه كم و», 2026-11-17)
    private val UNFINISHED = Regex("(^|\\s)(و|او|أو|يعني|بس|عشان|علشان|اللي|ان|إن|في|من|على|علي|لما|لو|ولا|مع|بتاع|بتاعت)$")
    private var continuing = false

    /** [first] = what he already asked with the name («آدم، بانادول بكام»): answered at once. */
    private fun startConvo(first: String = "") {
        inConvo = true; talkHistory.clear(); talkCtx = null; silentTurns = 0; replyCount = 0; errorTurns = 0
        setState("listening", "سامعك…")
        if (pageMay()) page.warm()      // it opens while he talks
        if (first.isNotBlank()) { beep(); onHeard(first); return }
        beginRequestListening()
    }

    private fun addTurn(who: String, text: String) {
        if (text.isBlank()) return
        talkHistory.add(JSONObject().put("who", who).put("text", text.take(400)))
        while (talkHistory.size > 8) talkHistory.removeAt(0)
    }

    /** After an answer: in a conversation, listen again at once (the short beep + buzz come when it really listens); otherwise back to waiting for the word. */
    private fun afterTurn() {
        if (!alive) return
        if (inConvo) beginRequestListening() else goIdle()
    }

    /**
     * «سامعك»: said the moment the speech engine really listens (owner 2026-11-17: «لو جيت كلمته وراها على طول بيفضل ساكت فترة، ما بيبعتش
     * رسالة ان هو فتح»). The first listen gets the full beep; every next one (in a conversation, a dictation piece) a short beep and a
     * short buzz, so he feels it with the phone in his pocket too.
     */
    private fun readyCue(first: Boolean) {
        ear.mute(250)   // the beep itself is not a sentence
        if (first) beep() else beepShort()
        if (!first) buzz()
    }

    private fun buzz() {
        try {
            val v = if (Build.VERSION.SDK_INT >= 31) (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as android.os.VibratorManager).defaultVibrator
                    else @Suppress("DEPRECATION") (getSystemService(Context.VIBRATOR_SERVICE) as android.os.Vibrator)
            v.vibrate(android.os.VibrationEffect.createOneShot(40, android.os.VibrationEffect.DEFAULT_AMPLITUDE))
        } catch (e: Throwable) { }
    }

    private fun beep() {
        try {
            val t = ToneGenerator(AudioManager.STREAM_MUSIC, 70)
            t.startTone(ToneGenerator.TONE_PROP_BEEP, 120)
            main.postDelayed({ try { t.release() } catch (e: Throwable) { } }, 400)
        } catch (e: Throwable) { }
    }

    private fun beepShort() {
        try {
            val t = ToneGenerator(AudioManager.STREAM_MUSIC, 50)
            t.startTone(ToneGenerator.TONE_PROP_ACK, 70)
            main.postDelayed({ try { t.release() } catch (e: Throwable) { } }, 300)
        } catch (e: Throwable) { }
    }

    // ---------- what he says after «آدم» ----------
    // Owner 2026-11-15: «ساعات بكلمه ومش بيرد اصلا» and «لو عايز اقول له على 7 8 اصناف … بيقوم جاي قافل عليا وياخد اول صنفين».
    // - Not heard right after the word: he is told («مسمعتكش، قول تاني») and listened to once more; then back to waiting quietly.
    // - Dictation: a request that starts with «سجّل / بيعة / فاتورة / اكتب / مرتجع / طلبية / ضيف / جرد» keeps listening piece after
    //   piece (a short beep between them) until he says «خلاص» or stops talking; all of it goes as ONE request.
    private var notHeardOnce = false
    private var collecting = false
    private val dictation = StringBuilder()
    private var pieces = 0

    /** [quiet] = he is already talking (he cut Adam): no beep. */
    private fun beginRequestListening(quiet: Boolean = false) {
        if (!Config.ready(this)) { speaker.say("لسه ماتظبطتش الإعدادات") { goIdle() }; return }
        val note = if (collecting) "كمّل… وقول «خلاص» لما تخلص" else if (inConvo && replyCount > 0) "في محادثة… قول «خلاص» للخروج" else "سامعك…"
        val first = !collecting && replyCount == 0 && silentTurns == 0 && errorTurns == 0 && !notHeardOnce
        // «لحظة…» until it really listens; then the beep and «سامعك» together (with the ear: at once)
        setState("listening", "لحظة…")
        ear.endMs = if (collecting) 1500 else 1000
        // in the system's conversation what he forgot is simply said after: it does not wait as long for more
        hearNext("convo", if (!collecting) 8000L else if (pageMay()) 3000L else 6000L,
            { text -> onHeard(text) },
            { code ->
                log("request not heard ($code)")
                if (collecting) { finishDictation(); return@hearNext }
                val nothingSaid = code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
                // the page counts the silences itself and ends the talk after two
                if (pageEar != 0 && (nothingSaid || errorTurns >= 3)) { errorTurns = 0; toEar(""); return@hearNext }
                // the phone's speech engine failed for a moment (busy / disconnected, e.g. right after the previous listen): try again
                // after a short pause instead of ending the conversation (11-17: «listen error 11» ended it after one answer)
                if (!nothingSaid && errorTurns < 3) {
                    errorTurns++
                    main.postDelayed({ if (alive && state == "listening") beginRequestListening() }, 700)
                    return@hearNext
                }
                // in a conversation, after an answer: one more quiet try, then the conversation ends (he walked away)
                if (inConvo && replyCount > 0) {
                    if (nothingSaid && silentTurns == 0) { silentTurns = 1; main.postDelayed({ if (alive && state == "listening") beginRequestListening() }, 300) } else goIdle()
                    return@hearNext
                }
                if (nothingSaid && !notHeardOnce) {
                    notHeardOnce = true
                    setState("speaking")
                    speaker.say("مسمعتكش، قول تاني") { if (alive) beginRequestListening() }
                } else goIdle()
            },
            { if (alive && state == "listening") { if (!quiet) readyCue(first); setState("listening", note) } }
        )
    }

    private fun onHeard(text: String) {
        notHeardOnce = false
        silentTurns = 0
        errorTurns = 0
        // «خلاص / شكرا / كده تمام» ends the conversation (in a dictation «خلاص» ends the dictation instead, below)
        if (!collecting && ENDS.matches(text.trim().replace(Regex("\\s+"), " "))) {
            if (pageEar != 0) { toEar("خلاص"); return }      // the page ends it (a card that waits is told of)
            inConvo = false
            saySimple("تمام")
            return
        }
        if (Stop.now(text) || (!collecting && Stop.enough(text))) { hush("he said so"); return }
        if (collecting && Stop.enough(text)) { finishDictation(); return }
        // «سجّل بصمتي» / «بصمة صوتي»: his voiceprint (in a conversation his voice already passed the old one, if there is one)
        if (!collecting && ENROLL_WORDS.containsMatchIn(fold(text))) { startEnroll(); return }
        val (piece, done) = stripDone(text)
        if (collecting) {
            if (piece.isNotBlank()) { dictation.append(' ').append(piece); pieces++ }
            log("dictation piece $pieces: " + piece.take(60))
            // a paused sentence ends with the piece that is itself finished
            val finished = continuing && !UNFINISHED.containsMatchIn(piece.trim())
            if (done || finished || pieces >= 10 || dictation.length > 1200) { continuing = false; finishDictation() } else beginRequestListening()
            return
        }
        if (!done && UNFINISHED.containsMatchIn(piece.trim())) {
            collecting = true; continuing = true
            dictation.setLength(0); dictation.append(piece.trim()); pieces = 1
            log("sentence not finished, listening on: " + piece.take(60))
            beginRequestListening()
            return
        }
        if (isDictation(piece) && !done) {
            collecting = true
            dictation.setLength(0); dictation.append(piece); pieces = 1
            log("dictation started: " + piece.take(60))
            beginRequestListening()
            return
        }
        handleText(if (piece.isNotBlank()) piece else text)
    }

    private fun finishDictation() {
        collecting = false
        continuing = false
        val t = dictation.toString().trim()
        dictation.setLength(0)
        if (t.isEmpty()) goIdle() else handleText(t)
    }

    /** [idle] = a «لي» command heard without his name («آدم 3»): the server stays quiet ({ignore}) unless there is a real answer. */
    private fun handleText(text: String, idle: Boolean = false) {
        val way = Router.way(text)
        val inPage = pageMay()
        if (inPage && !idle && way == Router.Way.PAGE) { toPage(text); return }
        val now = System.currentTimeMillis()
        if (now - lastUse > CONVO_MS) convo = newConvo()
        lastUse = now
        lastHeard = text
        setState("thinking", "«" + text.take(60) + "» بيدوّر…")
        log("asking" + (if (idle) " (لي)" else "") + ": " + text.take(80))
        val c = convo
        val hist = org.json.JSONArray(); for (t in talkHistory) hist.put(t)
        val tc = if (idle) null else talkCtx
        val e = epoch
        Thread {
            // the fast brain first (one call, ~2 s); handed over / no answer: the laptop's queue, as before
            val t0 = System.currentTimeMillis()
            val t = Api.talk(this, text, if (idle) org.json.JSONArray() else hist, tc, idle, inPage)
            if (t != null && t.optBoolean("ok") && t.optBoolean("ignore")) {
                log("not for Adam after all (" + t.optString("tool") + "), quiet")
                main.post { if (alive && e == epoch && state == "thinking") goIdle() }
                return@Thread
            }
            // a «لي» command and no server: quiet (it may not have been for Adam)
            if (idle && t == null) { main.post { if (alive && state == "thinking") goIdle() }; return@Thread }
            // a price it does not find is asked about in the conversation («وبكام ده» is about what was said there)
            val lost = inPage && !idle && way == Router.Way.QUICK && t != null && t.optString("speak").startsWith("مش لاقي")
            if (inPage && way != Router.Way.PHONE && (t == null || !t.optBoolean("ok") || t.optBoolean("handoff") || lost)) {
                log("to the conversation (" + (t?.optString("tool") ?: "no quick answer") + ")")
                main.post { if (alive && e == epoch) toPage(text) }
                return@Thread
            }
            if (t != null && t.optBoolean("ok") && !t.optBoolean("handoff")) {
                log("fast brain: " + t.optString("tool") + " in " + (System.currentTimeMillis() - t0) + " ms (server " + t.optLong("ms") + ")")
                main.post { if (alive && e == epoch) onTalk(text, t) }
                return@Thread
            }
            log(if (t == null) "fast brain: no answer, asking the laptop" else "fast brain handed over (" + t.optString("tool") + "), asking the laptop")
            if (e != epoch) return@Thread   // «وقف» before it was asked
            main.post { if (alive && e == epoch) { addTurn("me", text); if (t != null) speaker.say("ثانية بدوّر") { } } }
            val r = Api.ask(this, c, text)
            main.post { if (alive) { if (e == epoch) onAsked(r) else onAskedLate(r) } }
        }.start()
    }

    // ---------- the system's own conversation (TalkPage.kt) ----------
    private lateinit var page: TalkPage
    private var byHand = false          // this conversation was begun by his hand (the side key, the tile, a button), not by the word
    private var paged = false           // it is the page's: it says when Adam speaks and when he listens
        set(v) { field = v; pageBusy = v }
    private var pagePhase = ""          // what the page is doing: say | hear | yes | pick | think
    private var pageDoes = false        // his «أيوه» is being carried out just now
    private var wordsOver = false       // the words that are handed on were said over Adam's voice: never the yes to a card
    private var pageSays = 0            // the number of the page's sentence that is being said
    private var pageEar = 0             // the number of the page's listening that waits for his words
    private var pageKind = ""
    private var saidAt = 0L
    private var quietUntil = 0L         // a moment after «وقف»: what the page was just about to say is not said
    private var heldText: String? = null
    private var heldSeg: Ear.Segment? = null
    private var heldAt = 0L
    private var askedToSign = false

    /**
     * His accounts are spoken there and operations are done there: only for him. Either his voiceprint is on the phone (every sentence is
     * checked), or he began this conversation with his own hand on a phone that is open. Otherwise, and until he signs in once, the old way answers.
     */
    private fun pageMay(): Boolean {
        if (!Config.ready(this)) return false
        if (paged) return page.usable       // decided when it began: the screen going off in the middle of it changes nothing
        val his = if (Voiceprint.enrolled) ear.running || byHand else byHand && !(getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceLocked
        if (!his) return false
        if (page.state == "login" && !askedToSign) { askedToSign = true; notifySign() }
        return page.usable
    }

    private fun toPage(text: String) {
        lastHeard = text
        lastUse = System.currentTimeMillis()
        addTurn("me", text)
        talkCtx = null                  // the quick brain's own subject is old now
        if (pageEar != 0) { toEar(text); return }
        log("to the page: " + text.take(80))
        setState("thinking", "«" + text.take(60) + "» بيدوّر…")
        val e = epoch
        paged = true; inConvo = true; pagePhase = "think"
        // it is still opening: it cannot say so itself
        main.postDelayed({ if (alive && e == epoch && paged && page.state == "load" && state == "thinking" && !speaker.talking) speaker.say("لحظة") { } }, 2500)
        page.ask(text) { ok ->
            if (ok || !alive || e != epoch || !paged) return@ask
            log("the page is not there (" + page.state + "), the old way")
            paged = false; pagePhase = ""
            if (page.state == "login") pageMay()
            setState("thinking", "بيدوّر…")
            val c = convo
            Thread { val r = Api.ask(this, c, text); main.post { if (alive) { if (e == epoch) onAsked(r) else onAskedLate(r) } } }.start()
        }
    }

    /** His words (empty = nothing was said) to the listening the page asked for. */
    private fun toEar(text: String) {
        val n = pageEar
        val over = wordsOver
        pageEar = 0; wordsOver = false
        if (n == 0) return
        if (text.isNotEmpty()) { lastHeard = text; setState("thinking", "«" + text.take(60) + "»…") }
        saidAt = System.currentTimeMillis()
        page.heard(n, text, over) { ok -> if (!ok && paged) talk.pageGone() }
    }

    /** The side key or a button in the middle of it: he wants to talk now. */
    private fun pageAgain() {
        when (state) {
            "speaking" -> cutTo()
            "listening", "confirm" -> { cancelHear(); pageListenNow(false) }
            else -> beepShort()         // it is working on his last sentence; «وقف» stops it
        }
    }

    private fun pageListenNow(quiet: Boolean) {
        if (pageKind == "hear") { collecting = false; continuing = false; dictation.setLength(0); beginRequestListening(quiet); return }
        setState("confirm", if (pageKind == "pick") "قول الاسم أو الرقم" else "قول أيوه أو لا")
        // without his ear the phone's own engine would take anybody's «أيوه»: with a voiceprint it is not asked
        if (!ear.running && Voiceprint.enrolled && !ear.start()) { log("no ear for his answer"); main.postDelayed({ if (pageEar != 0 && want == null) toEar("") }, 3000); return }
        hearNext("confirm", 8000L, { said -> if (Stop.now(said)) hush("he said so") else toEar(said) }, { _ -> toEar("") }, { if (!quiet) readyCue(false) })
    }

    /** The conversation is over for Adam: the page is told, and nothing that waited is done. */
    private fun leavePage() {
        pageEar = 0; pageSays = 0; heldText = null; heldSeg = null
        if (::page.isInitialized) page.forget()
        if (!paged) return
        paged = false; pagePhase = ""; pageDoes = false
        page.stop()
    }

    private val talk = object : TalkPage.Host {
        /** The page speaks or listens: it is in a conversation Adam gave it, or he pressed «كلّمني» in it himself just now. */
        private fun on(): Boolean {
            if (paged) return true
            if (!alive || !modelsReady || state != "idle" || enrolling != null || !page.shown || System.currentTimeMillis() < quietUntil) return false
            log("talk: begun from the page")
            paged = true; inConvo = true; byHand = true
            talkHistory.clear(); talkCtx = null; replyCount = 0; silentTurns = 0; errorTurns = 0
            return true
        }
        override fun pageSay(n: Int, text: String) {
            if (!on()) { page.said(n, false); return }
            cancelHear(); pageEar = 0; pageDoes = false
            val s = heldSeg
            heldSeg = null
            bargeSeg = 0        // a sentence of his that goes on belongs to what was said before this one
            if (heldText != null && System.currentTimeMillis() - heldAt < 10_000) {
                // he asked for something: this is not begun, his words first
                if (pagePhase == "think") page.said(n, false) else page.cut()
                return
            }
            heldText = null
            if (s != null) main.post { if (alive && paged) checkOver(s.id, s.pcm, Voiceprint.score(s.vector), s) }
            pageSays = n
            lastReply = text
            lastUse = System.currentTimeMillis()
            replyCount++
            addTurn("adam", text)
            setState("speaking")
            speaker.sayAll(text) { whole ->
                if (pageSays != n || !alive) return@sayAll
                pageSays = 0; saidAt = System.currentTimeMillis()
                if (!paged) return@sayAll
                if (pagePhase == "think") setState("thinking", "بيدوّر…")
                page.said(n, whole)
            }
        }
        override fun pageHush() { if (pageSays != 0) { pageSays = 0; saidAt = System.currentTimeMillis(); speaker.stop() } }
        override fun pageListen(n: Int, kind: String) {
            if (!on()) { page.heard(n, "", false) { }; return }
            pageEar = n; pageKind = kind
            val fresh = System.currentTimeMillis() - heldAt < 10_000
            val t = if (fresh) heldText else null
            val s = if (fresh) heldSeg else null
            heldText = null; heldSeg = null
            if (t != null) { wordsOver = true; toEar(t); return }
            wordsOver = false
            pageListenNow(s != null || (bargeSeg != 0 && ear.inSentence))
            if (s != null) onSegment(s)
        }
        override fun pageDeaf() { if (paged && pageEar != 0) { pageEar = 0; cancelHear(); collecting = false } }
        override fun pageShow(text: String) { if (text.isNotBlank()) { postResult(text, null, true) } }
        override fun pageState(p: String) {
            if (p.isNotEmpty() && !on()) return
            pageDoes = p == "do"
            pagePhase = if (pageDoes) "think" else p
            if (paged && pagePhase == "think" && pageSays == 0 && pageEar == 0 && state != "thinking") setState("thinking", "بيدوّر…")
        }
        override fun pageOver() { if (paged) { paged = false; pagePhase = ""; goIdle() } }
        override fun pageGone() {
            if (!paged) return
            log("the page is gone in the middle of the conversation")
            val does = pageDoes
            paged = false; pagePhase = ""; pageSays = 0; pageEar = 0; pageDoes = false
            cancelHear()
            // it may have gone through: it must not be said again before he looks
            saySimple(if (does) MAYBE else "المحادثة وقفت، ناديني تاني")
        }
        override fun pageLog(m: String) { log(m); writeStatus() }
    }

    private fun onTalk(text: String, t: JSONObject) {
        addTurn("me", text)
        t.optJSONObject("ctx")?.let { talkCtx = it }
        if (t.optBoolean("end")) inConvo = false
        if (pageMay() && t.optString("tool") == "item_info") page.aside(text, t.optString("speak"))
        onReply(0L, t, true)
    }

    /** He said «وقف» while the request was being sent: its answer comes as a notification, not a word is said. */
    private fun onAskedLate(r: JSONObject?) {
        val id = r?.optLong("id") ?: 0L
        if (id > 0L) { hushed.add(id); poll(id, false) }
    }

    private fun onAsked(r: JSONObject?) {
        if (r == null) { saySimple("النت مش واصل عندي، جرّب تاني"); return }
        if (!r.optBoolean("ok")) {
            val msg = when (r.optString("error")) {
                "key" -> "مفتاح آدم مش مظبوط"
                "rate" -> "استنى شوية، بتسأل بسرعة"
                "no_pending" -> "الطلب ده خلص وقته، اسألني من الأول"
                else -> "مقدرتش أبعت السؤال"
            }
            saySimple(msg)
            return
        }
        val id = r.optLong("id")
        current = id
        if (!r.optBoolean("laptop_ok", true)) {
            // the laptop is off: the answer is spoken whenever it comes
            current = 0
            poll(id, false)
            saySimple("اللاب مقفول، هرد أول ما يفتح")
            return
        }
        poll(id, true)
    }

    private fun saySimple(text: String) {
        lastReply = text
        setState("speaking")
        speaker.say(text) { goIdle() }
    }

    /** Waits for the laptop's answer: every half second at first (the answer is spoken as soon as it is there), then every 10 seconds (up to 3 hours: the laptop may be switched on later). */
    private fun poll(id: Long, interactive: Boolean) {
        Thread {
            val start = System.currentTimeMillis()
            while (alive && System.currentTimeMillis() - start < POLL_MAX_MS) {
                try { Thread.sleep(if (System.currentTimeMillis() - start < 120_000) 500 else 10_000) } catch (e: InterruptedException) { return@Thread }
                val g = Api.get(this, id) ?: continue
                if (!g.optBoolean("ok")) { if (g.optString("error") == "none") return@Thread else continue }
                val status = g.optString("status")
                if (status == "done" || status == "error") {
                    val reply = g.optJSONObject("reply") ?: JSONObject()
                    main.post { if (alive) onReply(id, reply, interactive && current == id) }
                    return@Thread
                }
            }
            if (alive && interactive) main.post { if (current == id) saySimple("اتأخرت، جرّب تاني بعد شوية") }
        }.start()
    }

    private fun onReply(id: Long, reply: JSONObject, interactive: Boolean) {
        val speak = reply.optString("speak", "")
        val show = reply.optString("show", speak).ifEmpty { speak }
        if (hushed.remove(id)) { log("answer after «وقف»: shown, not spoken"); if (show.isNotEmpty()) postResult(show, null); return }
        lastReply = speak
        lastUse = System.currentTimeMillis()
        val confirm = if (interactive) reply.optJSONObject("confirm") else null
        // a late answer (the laptop was off) is told and shown, but nothing is opened or done behind his back
        val url = if (interactive) Actions.run(this, reply.optJSONArray("do_now")) else null
        val openUrl = url ?: Actions.openCommand(reply.optJSONObject("open"))?.let { Actions.botUrl(this, listOf(it)) }
        if (show.isNotEmpty()) postResult(show, openUrl)
        if (current == id) current = 0
        if (!interactive && state != "idle") return
        if (interactive) { replyCount++; addTurn("adam", speak) }
        setState("speaking")
        val walkObj = if (interactive) reply.optJSONObject("walk") else null
        if (walkObj != null) { startWalk(id, walkObj); return }
        if (confirm != null) {
            pendingConfirm = id
            askedConfirmAgain = false
            speaker.say(confirm.optString("say", speak)) { listenConfirm() }
        } else {
            speaker.say(speak) { if (interactive && reply.optBoolean("listen_again")) beginRequestListening() else if (interactive) afterTurn() else goIdle() }
        }
    }

    // ---------- a list read item by item (owner 2026-11-15: «افتح حقيبة النواقص اليومية … يقرا لي الاصناف وانا اقول له ايوه او لا») ----------
    // The laptop sends the whole list once (reply.walk); the phone reads it here without going back to the laptop between items:
    //   read: the items in groups of 6, «أكمّل؟» between groups;
    //   pick: one item, then «أيوه / لا / خلاص / كرر»; at the end «هحوّل 7 صنف … أكمّل؟» and only his «أيوه» sends the chosen items
    //         (as «pick:12,45,…», the answer to the proposal) - the laptop records only those, and only ones it proposed.
    private var walk: JSONObject? = null
    private var walkReq = 0L
    private var walkIdx = 0
    private var walkRetry = false
    private val walkPicked = ArrayList<Long>()

    private fun startWalk(id: Long, w: JSONObject) {
        walk = w; walkReq = id; walkIdx = 0; walkRetry = false; walkPicked.clear()
        log("walk " + w.optString("mode") + ": " + (w.optJSONArray("items")?.length() ?: 0) + " items")
        speaker.say(w.optString("intro")) { if (alive) walkNext() }
    }

    private fun walkItems(): org.json.JSONArray? = walk?.optJSONArray("items")

    private fun walkNext() {
        val w = walk ?: return goIdle()
        val items = walkItems() ?: return walkEnd()
        if (walkIdx >= items.length()) return walkEnd()
        setState("speaking", "بيقرا " + (walkIdx + 1) + " من " + items.length())
        if (w.optString("mode") == "read") {
            val sb = StringBuilder()
            var n = 0
            // 3 at a time, then «أكمّل؟»: while Adam speaks he cannot hear «خلاص» or «آدم» (2026-11-15: 6 at a time was too long)
            while (walkIdx < items.length() && n < 3) { sb.append(items.getJSONObject(walkIdx).optString("say")).append(". "); walkIdx++; n++ }
            speaker.say(sb.toString()) { if (!alive) return@say; if (walkIdx < items.length()) walkAskMore() else walkEnd() }
        } else {
            val it = items.getJSONObject(walkIdx)
            speaker.say(it.optString("say") + ". " + w.optString("ask", "أيوه ولا لا؟")) { if (alive) walkListen() }
        }
    }

    private fun walkAskMore() {
        speaker.say("أكمّل؟") {
            setState("confirm", "أكمّل؟")
            hearNext("confirm", 8000L, { said -> if (classify(said) == 1) walkNext() else walkEnd() }, { _ -> walkEnd() }, { readyCue(false) })
        }
    }

    // 1 yes, -1 no, 2 stop («خلاص / كفاية / بس»), 3 repeat («كرر / تاني / اعيد»), 0 unclear
    private fun walkAnswer(said: String): Int {
        val t = said.trim()
        if (Regex("(خلاص|كفايه|كفاية|بس كده|انهي|اقف|ستوب|stop)").containsMatchIn(t)) return 2
        if (Regex("(كرر|كررها|تاني|اعيد|اعد|قول تاني)").containsMatchIn(t)) return 3
        return classify(t)
    }

    private fun walkListen() {
        setState("confirm", "أيوه / لا / خلاص")
        hearNext("confirm", 8000L,
            { said ->
                lastHeard = said
                when (walkAnswer(said)) {
                    1 -> { walkItems()?.optJSONObject(walkIdx)?.optLong("id")?.let { walkPicked.add(it) }; walkIdx++; walkRetry = false; walkNext() }
                    -1 -> { walkIdx++; walkRetry = false; walkNext() }
                    2 -> walkEnd()
                    3 -> walkNext()
                    else -> walkUnclear()
                }
            },
            { _ -> walkUnclear() }, { readyCue(false) }
        )
    }

    private fun walkUnclear() {
        if (!walkRetry) { walkRetry = true; speaker.say("أيوه ولا لا؟") { if (alive) walkListen() } }
        else { walkRetry = false; walkIdx++; walkNext() }   // no clear answer twice: this item is left out
    }

    private fun walkEnd() {
        val w = walk ?: return goIdle()
        if (w.optString("mode") == "read") { walk = null; speaker.say(w.optString("end_say", "خلصت")) { afterTurn() }; return }
        if (walkPicked.isEmpty()) { walk = null; speaker.say(w.optString("none_say", "ماختارتش حاجة")) { goIdle() }; return }
        val say = w.optString("final_tpl", "أكمّل؟").replace("{n}", walkPicked.size.toString())
        askedConfirmAgain = false
        speaker.say(say) { if (alive) walkConfirm() }
    }

    private fun walkConfirm() {
        setState("confirm", "قول أيوه أو لا")
        hearNext("confirm", 8000L,
            { said ->
                lastHeard = said
                when (classify(said)) {
                    1 -> { pendingConfirm = walkReq; val ids = walkPicked.joinToString(","); walk = null; sendConfirm("yes", "pick:$ids") }
                    -1 -> { walk = null; saySimple("تمام، ماعملتش حاجة") }
                    else -> walkConfirmAgain()
                }
            },
            { _ -> walkConfirmAgain() }, { readyCue(false) }
        )
    }

    private fun walkConfirmAgain() {
        if (!askedConfirmAgain) { askedConfirmAgain = true; speaker.say("قول أيوه أو لا") { if (alive) walkConfirm() } }
        else { walk = null; saySimple("تمام، ماعملتش حاجة") }
    }

    // ---------- «أيوه» / «لا» ----------
    private fun listenConfirm() {
        setState("confirm", "قول أيوه أو لا")
        hearNext("confirm", 8000L,
            { said ->
                lastHeard = said
                when (classify(said)) {
                    1 -> sendConfirm("yes", said)
                    -1 -> sendConfirm("no", said)
                    else -> reAsk()
                }
            },
            { _ -> reAsk() }, { readyCue(false) }
        )
    }

    private fun reAsk() {
        if (!askedConfirmAgain) {
            askedConfirmAgain = true
            setState("speaking")
            speaker.say("قول أيوه أو لا") { listenConfirm() }
        } else {
            // no clear answer twice: nothing is done
            pendingConfirm = 0
            saySimple("تمام، ماعملتش حاجة")
        }
    }

    private fun sendConfirm(answer: String, said: String) {
        val of = pendingConfirm
        pendingConfirm = 0
        lastUse = System.currentTimeMillis()
        setState("thinking", if (answer == "yes") "بينفّذ…" else "بيلغي…")
        val c = convo
        val e = epoch
        Thread {
            val r = Api.ask(this, c, said, of, answer)
            main.post { if (alive) { if (e == epoch) onAsked(r) else onAskedLate(r) } }
        }.start()
    }

    // ---------- notifications ----------
    private fun createChannels() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel(CH_LISTEN, "آدم صاحي", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        nm.createNotificationChannel(NotificationChannel(CH_RESULT, "ردود آدم", NotificationManager.IMPORTANCE_HIGH))
    }

    private fun listeningNotification(note: String?): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val ask = PendingIntent.getService(this, 3, Intent(this, AdamService::class.java).setAction(ACTION_ASK_AGAIN), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = Notification.Builder(this, CH_LISTEN)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("● آدم صاحي")
            .setContentText(note ?: if (Voiceprint.enrolled) "قول «آدم» أو أمر بـ«لي» (بيع لي، افتحلي…)" else "قول «آدم» وبعدها طلبك")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_btn_speak_now), "اسأل", ask).build())
        // «آدم 3»: no voiceprint yet: one tap records it (8 sentences he repeats after Adam)
        if (!Voiceprint.enrolled && Models.speaker != null && enrolling == null) {
            val enroll = PendingIntent.getService(this, 5, Intent(this, AdamService::class.java).setAction(ACTION_ENROLL), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            b.addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_btn_speak_now), "سجّل بصمتي", enroll).build())
        }
        // while a list is being read: «وقّف» stops it at once (he can also just talk over Adam now)
        if (walk != null) {
            val stop = PendingIntent.getService(this, 4, Intent(this, AdamService::class.java).setAction(ACTION_STOP_WALK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            b.addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel), "وقّف", stop).build())
        }
        return b.build()
    }

    private fun notifyListening(note: String?) {
        try {
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(ID_LISTEN, listeningNotification(note))
        } catch (e: Throwable) { }
    }

    private fun pageIntent(code: Int): PendingIntent = PendingIntent.getActivity(this, code, Intent(this, PageActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** Once: the conversation needs him to sign in, by his own hand, in Adam's own screen. */
    private fun notifySign() {
        try {
            val b = Notification.Builder(this, CH_RESULT).setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("آدم").setContentText("سجّل دخولك هنا مرة واحدة، وآدم يكلّمك زي «اسأل السيستم» بالظبط").setContentIntent(pageIntent(7)).setAutoCancel(true)
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(ID_SIGN, b.build())
        } catch (e: Throwable) { }
    }

    /** [fromPage] = the whole of it, with its card or table, is in Adam's own conversation screen. */
    private fun postResult(text: String, openUrl: String?, fromPage: Boolean = false) {
        try {
            val b = Notification.Builder(this, CH_RESULT)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("آدم")
                .setContentText(text.lineSequence().firstOrNull() ?: text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true)
            if (fromPage) b.setContentIntent(pageIntent(8))
            if (openUrl != null) {
                val pi = PendingIntent.getActivity(this, 1, Actions.viewIntent(this, openUrl), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
                b.setContentIntent(pi)
                b.addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_menu_view), "افتح", pi).build())
            }
            val again = PendingIntent.getService(this, 2, Intent(this, AdamService::class.java).setAction(ACTION_ASK_AGAIN), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            b.addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_btn_speak_now), "اسأل تاني", again).build())
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(ID_RESULT, b.build())
        } catch (e: Throwable) {
            log("result notification failed: " + e.message)
        }
    }

    private fun notifyOpenApp(text: String) {
        try {
            val pi = PendingIntent.getActivity(this, 9, Intent(this, MainActivity::class.java).putExtra("autostart", true), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val b = Notification.Builder(this, CH_RESULT).setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle("آدم").setContentText(text).setContentIntent(pi).setAutoCancel(true)
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(ID_RESULT, b.build())
        } catch (e: Throwable) { }
    }
}
