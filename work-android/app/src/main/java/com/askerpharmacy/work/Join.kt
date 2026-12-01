package com.askerpharmacy.work

import android.content.Context
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.firebase.messaging.FirebaseMessaging
import java.util.concurrent.TimeUnit

/** Joining this phone to the user who tapped the system's button (never on the main thread). */
object Join {
    fun version(ctx: Context): String = try { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

    /** Returns null when joined (the name is kept), or the reason in his words. */
    fun pair(ctx: Context, code: String): String? {
        if (!WorkApp.pushReady) return Plain.pairError("push")
        val token = try {
            Tasks.await(FirebaseMessaging.getInstance().token, 30, TimeUnit.SECONDS)
        } catch (e: Exception) {
            Log.w("WorkJoin", "no token: $e")
            return Plain.pairError("push")
        }
        val (status, text) = Net.post(Plain.pairBody(code, token, version(ctx)))
        Log.i("WorkJoin", "pair: $status")
        if (status == 0) return Plain.pairError("net")
        if (Plain.field(text, "ok") != "true") return Plain.pairError(Plain.field(text, "error"))
        val p = Prefs(ctx)
        p.device = Plain.field(text, "device") ?: ""
        p.secret = Plain.field(text, "secret") ?: ""
        p.name = Plain.field(text, "name") ?: ""
        return if (p.joined) null else Plain.pairError(null)
    }
}
