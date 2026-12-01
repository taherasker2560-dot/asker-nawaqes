package com.askerpharmacy.work

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log

/** A work alert on the phone: the notification (a tap opens the system on its section), then the sentence out loud. */
object Alerts {
    private const val CHANNEL = "work"

    fun channel(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "تنبيهات الشغل", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "صور مطلوبة، وكشف الإكسبير أول الشهر"
                enableVibration(true)
            })
        }
    }

    fun show(ctx: Context, a: Plain.Alert) {
        channel(ctx)
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(Plain.openUrl(a.tab, a.view))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val pi = PendingIntent.getActivity(ctx, (a.tab + a.id).hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_work)
            .setContentTitle(a.title)
            .setContentText(a.body)
            .setStyle(Notification.BigTextStyle().bigText(a.body))
            .setAutoCancel(true)
            .setContentIntent(pi)
            .setCategory(Notification.CATEGORY_MESSAGE)
            .build()
        // one notification per section: a newer «صور مطلوبة» replaces the older one
        ctx.getSystemService(NotificationManager::class.java).notify(("work-" + a.tab).hashCode(), n)
        Log.i("WorkAlert", "shown: ${a.title}")
    }

    /** Google's push (or the CI's debug door) brings the data: shown, then said when the voice is on and there is a sentence. */
    fun handle(ctx: Context, data: Map<String, String>) {
        val a = Plain.alert(data) ?: return
        val prefs = Prefs(ctx)
        // the same alert twice (a push sent again) is shown and said once
        if (a.id.isNotEmpty() && prefs.last == a.id) return
        if (a.id.isNotEmpty()) prefs.last = a.id
        show(ctx, a)
        if (prefs.voice && a.say.isNotEmpty()) Speaker.say(ctx, a.say)
    }
}
