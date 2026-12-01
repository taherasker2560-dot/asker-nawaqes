package com.askerpharmacy.work

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * The app's one screen: is this phone joined (and to whom), the notification permission, «🔊 جرّب الصوت», the voice switch, open the system,
 * a newer build. The system's join link (askerwork://pair?c=…) lands here and is carried out at once.
 */
class MainActivity : Activity() {
    private var joining: String? = null   // a message while joining / its result
    private var newer: Int? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        askNotifications()
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onResume() {
        super.onResume()
        draw()
        Thread {
            val latest = Plain.latestCode(Net.get(Plain.LATEST))
            val info = packageManager.getPackageInfo(packageName, 0)
            @Suppress("DEPRECATION") val mine = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
            if (latest != null && latest > mine) runOnUiThread { newer = latest; draw() }
        }.start()
    }

    private fun askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        draw()
    }

    private fun handle(i: Intent?) {
        val code = Plain.pairCode(i?.dataString) ?: run {
            if (i?.data != null) { joining = "الرابط ده مش مظبوط. ارجع للسيستم ودوس «📢 التنبيه الناطق» تاني."; draw() }
            return
        }
        joining = "بيوصّل الموبايل ده…"
        draw()
        Thread {
            val err = Join.pair(this, code)
            runOnUiThread {
                joining = err ?: "✅ اتوصّل. أي تنبيه شغل جديد هيوصلك بصوت حتى والسيستم مقفول."
                draw()
            }
            if (err == null) Speaker.say(this, "تنبيهات الشغل اشتغلت على الموبايل ده")
        }.start()
    }

    private fun draw() {
        val d = resources.displayMetrics.density
        val pad = (20 * d).toInt()
        val p = Prefs(this)
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            setBackgroundColor(Color.WHITE)
            layoutDirection = View.LAYOUT_DIRECTION_RTL
        }
        fun line(t: String, size: Float = 16f, bold: Boolean = false, color: String = "#1A1C1B", desc: String? = null) = box.addView(TextView(this).apply {
            text = t
            textSize = size
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor(color))
            setPadding(0, (8 * d).toInt(), 0, (8 * d).toInt())
            if (desc != null) contentDescription = desc
        })
        fun button(t: String, desc: String, go: () -> Unit) = box.addView(Button(this).apply {
            text = t
            contentDescription = desc
            setOnClickListener { go() }
        })
        box.addView(TextView(this).apply {
            text = "📢 تنبيهات الشغل"
            textSize = 24f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(Color.parseColor("#175678"))
            gravity = Gravity.CENTER
        })
        val status = when {
            !WorkApp.pushReady -> "التطبيق ده لسه ما اتوصلش بخدمة جوجل للتنبيهات. استنى تحديث جاي."
            p.joined -> "✅ متوصل${if (p.name.isNotEmpty()) ": " + p.name else ""}. أي تنبيه شغل جديد هيوصلك بصوت حتى والسيستم مقفول."
            else -> "لسه مش متوصل. افتح السيستم من كروم، وعلى الرئيسية دوس «📢 التنبيه الناطق»."
        }
        line(status, desc = "work-status")
        joining?.let { line(it, bold = true, color = "#175678", desc = "work-join") }
        val notesOn = getSystemService(NotificationManager::class.java).areNotificationsEnabled()
        if (!notesOn) {
            line("الإشعارات مقفولة للتطبيق ده: مش هيوصلك حاجة.", color = "#B3261E", desc = "work-notes-off")
            button("افتح إعدادات الإشعارات", "work-notes-settings") {
                startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
            }
        }
        box.addView(CheckBox(this).apply {
            text = "النطق شغال"
            textSize = 16f
            isChecked = p.voice
            contentDescription = "work-voice"
            setOnCheckedChangeListener { _, on -> p.voice = on }
        })
        button("🔊 جرّب الصوت", "work-test") { Thread { Speaker.say(this, "ده صوت تنبيهات الشغل") }.start() }
        button("افتح السيستم", "work-open") {
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Plain.SYSTEM))) } catch (e: Exception) { /* no browser */ }
        }
        newer?.let {
            line("فيه إصدار أحدث من التطبيق.", bold = true, color = "#175678")
            button("نزّل الإصدار الجديد", "work-update") {
                try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Plain.APK))) } catch (e: Exception) { /* no browser */ }
            }
        }
        line("الإصدار ${Join.version(this)}", 13f, color = "#55606B", desc = "work-version")
        setContentView(ScrollView(this).apply { addView(box) })
    }
}
