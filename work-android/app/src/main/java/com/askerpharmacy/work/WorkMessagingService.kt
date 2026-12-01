package com.askerpharmacy.work

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Google's push: a work alert (data message) even with the app closed; and a new token, told to the server with the phone's key. */
class WorkMessagingService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        Log.i("WorkPush", "message ${message.messageId}")
        Alerts.handle(this, message.data)
    }

    override fun onNewToken(token: String) {
        val p = Prefs(this)
        if (!p.joined) return
        val r = Net.post(Plain.tokenBody(p.device, p.secret, token, Join.version(this)))
        Log.i("WorkPush", "new token told: ${r.first}")
    }
}
