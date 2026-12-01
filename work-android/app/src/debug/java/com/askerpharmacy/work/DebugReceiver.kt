package com.askerpharmacy.work

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** CI only (debug build): «am broadcast -n …/.DebugReceiver --es title … --es say …» = the same path as a push from Google. */
class DebugReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val data = mutableMapOf<String, String>()
        for (k in listOf("id", "title", "body", "say", "tab", "view")) intent.getStringExtra(k)?.let { data[k] = it }
        val r = goAsync()
        Thread { try { Alerts.handle(ctx, data) } finally { r.finish() } }.start()
    }
}
