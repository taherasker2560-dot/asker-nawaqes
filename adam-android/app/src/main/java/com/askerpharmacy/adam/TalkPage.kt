package com.askerpharmacy.adam

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.MutableContextWrapper
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * The system's own conversation («اسأل السيستم» → «كلّمني», ar/ask-talk.js) inside Adam (owner 2027-01-02, in the system's chat: «قوله يحدث
 * ادم قبل ما اوصله عالموبايل باللى طلبناه»). The page is kept open here out of sight, signed in once by his own hand (PageActivity): it has
 * the conversation, its memory and the operation cards. Adam is its ear and its voice: the page tells him what to say and when to listen
 * (Bridge), he tells it what he heard (ask / heard). Nothing is done on a card before the page itself hears «أيوه» to what was read.
 * Only the system's own page is ever opened here, and nothing of it opens another app while nobody is looking at it.
 * One in the process; the main thread only.
 */
class TalkPage private constructor(private val app: Context) {
    /** AdamService: the ear and the voice. */
    interface Host {
        fun pageSay(n: Int, text: String)
        fun pageHush()
        fun pageListen(n: Int, kind: String)
        fun pageDeaf()
        fun pageShow(text: String)
        fun pageState(p: String)
        fun pageOver()
        fun pageGone()
        fun pageLog(m: String)
    }

    companion object {
        private const val READY_MS = 25_000L
        const val KEEP_MS = 30 * 60_000L          // the same half hour the page keeps the conversation for (ar/ask.js)

        @SuppressLint("StaticFieldLeak")          // the application's context only; an activity's is given back in leave()
        private var one: TalkPage? = null
        fun get(ctx: Context): TalkPage = one ?: TalkPage(ctx.applicationContext).also { one = it }
    }

    private val main = Handler(Looper.getMainLooper())
    private val base = MutableContextWrapper(app)
    private var web: WebView? = null
    private var gen = 0                           // a page that was thrown away has nothing more to say
    private var lastUse = 0L
    private var activity: Activity? = null
    private var frame: ViewGroup? = null          // its place on PageActivity's window
    private var waiting: ((Boolean) -> Unit)? = null
    private var waitingFor = ""
    private val asides = ArrayList<Pair<String, String>>()
    private var files: ValueCallback<Array<Uri>>? = null
    private var photo: Uri? = null
    var host: Host? = null

    /** "" closed, "load" opening, "ask" ready, "login" he has not signed in, "staff" somebody else's account, "bad" it did not open. */
    var state = ""
        private set(v) { if (v != field) stateAt = System.currentTimeMillis(); field = v }
    private var stateAt = 0L
    /** He has it in front of him now. */
    val shown: Boolean get() = activity != null
    /** Worth waiting for: not known to be signed out (then the old way answers until he signs in). */
    val usable: Boolean get() = !signedOut || stale
    private val signedOut get() = state == "login" || state == "staff"
    /** Asked again after an hour: a phone without the net may have looked signed out. */
    private val stale get() = signedOut && !shown && System.currentTimeMillis() - stateAt > 60 * 60_000L

    private fun log(m: String) { host?.pageLog(m) }

    /** It never knows that it is out of sight: a hidden page is slowed down to one step a second or a minute. */
    private class Web(ctx: Context) : WebView(ctx) {
        override fun onWindowVisibilityChanged(visibility: Int) = super.onWindowVisibilityChanged(View.VISIBLE)
    }

    private inner class Bridge(private val my: Int) {
        private fun on(f: (Host) -> Unit) { main.post { if (my == gen) { lastUse = System.currentTimeMillis(); host?.let(f) } } }
        @JavascriptInterface fun say(n: Int, text: String?) = on { it.pageSay(n, text ?: "") }
        @JavascriptInterface fun hush() = on { it.pageHush() }
        @JavascriptInterface fun listen(n: Int, kind: String?) = on { it.pageListen(n, kind ?: "hear") }
        @JavascriptInterface fun deaf() = on { it.pageDeaf() }
        @JavascriptInterface fun show(text: String?) = on { it.pageShow(text ?: "") }
        @JavascriptInterface fun state(p: String?) = on { it.pageState(p ?: "") }
        @JavascriptInterface fun over() = on { it.pageOver() }
        /** A page of the system, pressed by his hand: in the system's own app. */
        @JavascriptInterface fun open(cmd: String?) { main.post { if (my == gen && shown) cmd?.let { Actions.openUrl(activity ?: app, Actions.botUrl(app, listOf(it))) } } }
        @JavascriptInterface fun ready(s: String?) { main.post { if (my == gen) onReady(s ?: "") } }
    }

    private fun onReady(s: String) {
        val was = state
        state = if (s == "ask") "ask" else if (s == "staff") "staff" else "login"
        if (was != state) log("page: $state")
        if (state == "ask") {
            for (a in asides) js("aside", JSONObject.quote(a.first) + "," + JSONObject.quote(a.second)) {}
            asides.clear()
        }
        settle(state == "ask")
        if (was == "ask" && state != "ask") host?.pageGone()      // signed out in the middle of it
    }

    private fun settle(ok: Boolean) {
        val w = waiting ?: return
        val text = waitingFor
        waiting = null; waitingFor = ""
        if (!ok) { w(false); return }
        js("start", JSONObject.quote(text)) { w(it) }
    }

    /** AskerAskTalk.host([what], [args]); [done] = the page is there and took it. */
    private fun js(what: String, args: String, done: (Boolean) -> Unit) {
        val w = web ?: return done(false)
        lastUse = System.currentTimeMillis()
        w.evaluateJavascript("(function(){try{if(!window.AskerAskTalk||!window.AskerAskTalk.host)return 0;return window.AskerAskTalk.host('$what'" +
            (if (args.isEmpty()) "" else ",$args") + ")===false?0:1}catch(e){return 0}})()") { r -> done(r == "1") }
    }

    private fun samePage(u: Uri): Boolean {
        val p = Uri.parse(Config.botUrl(app))
        return u.scheme == p.scheme && u.authority == p.authority && u.path == p.path
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open() {
        drop()
        val my = ++gen
        state = "load"
        val t0 = System.currentTimeMillis()
        if (BuildConfig.TEST) WebView.setWebContentsDebuggingEnabled(true)
        val w = try { Web(base) } catch (e: Throwable) { log("page: no web view (" + e.message + ")"); state = "bad"; settle(false); return }
        web = w
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(false)
            setGeolocationEnabled(false)
            textZoom = 100
        }
        // the page goes on working while the screen is off and another app is in front
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        w.addJavascriptInterface(Bridge(my), "AdamHost")
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                if (samePage(request.url)) return false
                // WhatsApp, a photo, another page: outside, and only while he looks at it
                if (shown) try { (activity ?: app).startActivity(Intent(Intent.ACTION_VIEW, request.url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Throwable) { log("page: nothing opens that address") }
                return true
            }
            override fun onPageFinished(view: WebView, url: String?) { if (my == gen) { looked(); log("page: loaded in " + (System.currentTimeMillis() - t0) + " ms") } }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) { if (my == gen && request.isForMainFrame) bad("" + error.description) }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, r: WebResourceResponse) { if (my == gen && request.isForMainFrame) bad("http " + r.statusCode) }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (my == gen) { log("page: it was closed by the phone"); drop(); state = ""; settle(false); host?.pageGone() }
                return true
            }
        }
        w.webChromeClient = object : WebChromeClient() {
            override fun onJsAlert(v: WebView, u: String?, m: String?, r: JsResult): Boolean { if (shown) return false; r.cancel(); return true }
            override fun onJsConfirm(v: WebView, u: String?, m: String?, r: JsResult): Boolean { if (shown) return false; r.cancel(); return true }
            override fun onJsPrompt(v: WebView, u: String?, m: String?, d: String?, r: JsPromptResult): Boolean { if (shown) return false; r.cancel(); return true }
            override fun onPermissionRequest(request: PermissionRequest) = request.deny()
            override fun onConsoleMessage(m: ConsoleMessage): Boolean { if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) log("page error at line " + m.lineNumber() + ": " + m.message().take(140)); return true }
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                val a = activity as? PageActivity ?: return false
                files?.onReceiveValue(null)
                files = cb
                photo = null
                return try { photo = a.choose(p); true } catch (e: Throwable) { files = null; log("page: no file picker (" + e.message + ")"); false }
            }
        }
        size(w)
        place()
        w.loadUrl(Config.botUrl(app))
        lastUse = System.currentTimeMillis()
        main.postDelayed({ if (my == gen && state == "load") bad("no answer in " + READY_MS / 1000 + " s") }, READY_MS)
    }

    private fun bad(why: String) {
        log("page: did not open ($why)")
        if (!shown) drop()
        state = "bad"
        settle(false)
    }

    private fun size(w: WebView) {
        val m = app.resources.displayMetrics
        w.measure(View.MeasureSpec.makeMeasureSpec(m.widthPixels, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(m.heightPixels, View.MeasureSpec.EXACTLY))
        w.layout(0, 0, m.widthPixels, m.heightPixels)
    }

    /** The page is thrown away (its conversation goes on in the next one for half an hour, by its number). */
    private fun drop() {
        gen++
        files?.onReceiveValue(null); files = null
        val w = web ?: return
        web = null
        try { (w.parent as? ViewGroup)?.removeView(w) } catch (e: Throwable) { }
        try { w.stopLoading(); w.removeJavascriptInterface("AdamHost"); w.destroy() } catch (e: Throwable) { }
    }

    // ---------- told by Adam ----------
    /** He was called: the page is opened now, while he talks. */
    fun warm() { if (web == null || state == "bad" || state == "" || stale) open() }

    /** A sentence of his begins (or goes on) the conversation; [done] false = the page is not there or not signed in: the old way. */
    fun ask(text: String, done: (Boolean) -> Unit) {
        // the page is still opening and he said more: one message
        waitingFor = if (waiting == null) text else "$waitingFor، $text"
        waiting = done
        warm()
        if (state == "ask") settle(true) else if (state != "load") settle(false)
    }

    /** What was waiting for the page to open is not wanted any more. */
    fun forget() { waiting = null; waitingFor = "" }

    /** [over] = he said it while Adam was speaking: never the yes to a card. */
    fun heard(n: Int, text: String, over: Boolean, done: (Boolean) -> Unit) = js("heard", "$n," + JSONObject.quote(text) + ",$over", done)
    fun said(n: Int, whole: Boolean) = js("said", "$n,$whole") {}
    fun cut() = js("cut", "") {}
    fun stop() = js("stop", "") {}

    /** What Adam answered by himself (a price): the conversation must know it. */
    fun aside(q: String, a: String) {
        if (q.isBlank() || a.isBlank()) return
        if (state == "ask") js("aside", JSONObject.quote(q) + "," + JSONObject.quote(a)) {}
        else { asides.add(Pair(q, a)); while (asides.size > 4) asides.removeAt(0) }
    }

    /** Every 15 seconds: nobody talked to it or looked at it for half an hour → it is closed and its memory given back to the phone. */
    fun tick(busy: Boolean) {
        if (web == null || shown || busy || waiting != null || System.currentTimeMillis() - lastUse < KEEP_MS) return
        log("page: closed after half an hour of quiet")
        drop(); state = if (usable) "" else state; asides.clear()
    }

    // ---------- on the screen (PageActivity) ----------
    fun show(a: Activity, into: ViewGroup) {
        activity = a
        frame = into
        base.baseContext = a
        if (web == null || state == "bad") open() else { place(); looked() }
    }

    private fun place() {
        val w = web ?: return
        val into = frame ?: return
        if (w.parent === into) return
        (w.parent as? ViewGroup)?.removeView(w)
        into.addView(w, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    /** He left the screen: the page stays as it is (also a card that waits), it only may not open anything any more. */
    fun away(a: Activity) { if (activity === a) { activity = null; looked() } }

    /** Out of sight nothing of it moves (ar/ask.css): a phone in a pocket has nothing to draw. */
    private fun looked() { web?.evaluateJavascript("document.documentElement.classList.toggle('adam-shown',$shown)", null) }

    /** The screen is closed for good: a page taken off its window counts as hidden, so the next conversation gets a fresh one (the same conversation for the brain). */
    fun leave(a: Activity, busy: Boolean) {
        if (base.baseContext !== a) return
        away(a)
        frame = null
        base.baseContext = app
        val w = web ?: return
        if (busy) { (w.parent as? ViewGroup)?.removeView(w); size(w) } else { drop(); if (usable) state = "" }
    }

    fun back(): Boolean { val w = web ?: return false; if (!w.canGoBack()) return false; w.goBack(); return true }

    fun picked(r: Array<Uri>?, camera: Boolean) {
        val cb = files ?: return
        files = null
        val p = photo
        photo = null
        cb.onReceiveValue(if (camera && p != null) arrayOf(p) else r)
    }
}
