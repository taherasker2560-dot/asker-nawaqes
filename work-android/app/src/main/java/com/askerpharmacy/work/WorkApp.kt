package com.askerpharmacy.work

import android.app.Application
import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

/** Starts Google's push with the settings built into the app (no google-services plugin: the build reads the file itself, see app/build.gradle.kts). */
class WorkApp : Application() {
    override fun onCreate() {
        super.onCreate()
        pushReady = startPush(this)
    }

    companion object {
        @Volatile var pushReady = false

        fun startPush(ctx: Context): Boolean {
            if (BuildConfig.FB_APP.isEmpty() || BuildConfig.FB_KEY.isEmpty()) {
                Log.i("WorkApp", "push: not set up in this build")
                return false
            }
            return try {
                if (FirebaseApp.getApps(ctx).isEmpty()) {
                    FirebaseApp.initializeApp(ctx, FirebaseOptions.Builder()
                        .setApplicationId(BuildConfig.FB_APP)
                        .setApiKey(BuildConfig.FB_KEY)
                        .setProjectId(BuildConfig.FB_PROJECT)
                        .setGcmSenderId(BuildConfig.FB_SENDER)
                        .build())
                }
                true
            } catch (e: Exception) {
                Log.w("WorkApp", "push: could not start: $e")
                false
            }
        }
    }
}

/** What the app keeps on the phone: who it is joined to, its key, and the voice switch. */
class Prefs(ctx: Context) {
    private val p = ctx.getSharedPreferences("work", Context.MODE_PRIVATE)
    var device: String get() = p.getString("device", "") ?: ""; set(v) = p.edit().putString("device", v).apply()
    var secret: String get() = p.getString("secret", "") ?: ""; set(v) = p.edit().putString("secret", v).apply()
    var name: String get() = p.getString("name", "") ?: ""; set(v) = p.edit().putString("name", v).apply()
    var voice: Boolean get() = p.getBoolean("voice", true); set(v) = p.edit().putBoolean("voice", v).apply()
    var last: String get() = p.getString("last", "") ?: ""; set(v) = p.edit().putString("last", v).apply()
    val joined: Boolean get() = device.isNotEmpty() && secret.isNotEmpty()
}
