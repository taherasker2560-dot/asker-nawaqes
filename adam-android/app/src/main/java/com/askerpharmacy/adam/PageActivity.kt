package com.askerpharmacy.adam

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.WebChromeClient
import android.widget.FrameLayout

/**
 * «محادثة آدم»: the conversation Adam has out of sight (TalkPage), on the screen: he signs in here once by his own hand, and sees the
 * cards, the tables and the photos here. Not over the lock screen. Leaving it changes nothing in the conversation.
 */
class PageActivity : Activity() {
    private lateinit var root: FrameLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        root = FrameLayout(this)
        root.setBackgroundColor(Color.rgb(0x21, 0x7b, 0xab))      // the system's colour, behind the phone's own bar too
        // Android 15 draws an app under its bars and the keyboard: the page gets the room between them
        root.setOnApplyWindowInsetsListener { v, i ->
            if (Build.VERSION.SDK_INT >= 30) {
                val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                v.setPadding(b.left, b.top, b.right, b.bottom)
                WindowInsets.CONSUMED
            } else {
                @Suppress("DEPRECATION") v.setPadding(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom)
                @Suppress("DEPRECATION") i.consumeSystemWindowInsets()
            }
        }
        setContentView(root, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.visibility = View.VISIBLE
    }

    override fun onStart() { super.onStart(); TalkPage.get(this).show(this, root) }
    override fun onStop() { TalkPage.get(this).away(this); super.onStop() }
    override fun onDestroy() { TalkPage.get(this).leave(this, AdamService.pageBusy); super.onDestroy() }

    /** Back puts it away as it is: closing it would take the page off its window. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (!TalkPage.get(this).back()) moveTaskToBack(true) }

    // ---------- 📎 ----------
    /** Opens the phone's picker, or its camera (the picture then goes to the returned address). */
    fun choose(p: WebChromeClient.FileChooserParams): Uri? {
        if (p.isCaptureEnabled && Build.VERSION.SDK_INT >= 29) {
            val to = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, "adam_" + System.currentTimeMillis() + ".jpg")
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
            })
            if (to != null) try {
                @Suppress("DEPRECATION")
                startActivityForResult(Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, to).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION), CAMERA)
                return to
            } catch (e: Throwable) { try { contentResolver.delete(to, null, null) } catch (x: Throwable) { } }
        }
        @Suppress("DEPRECATION")
        startActivityForResult(p.createIntent().apply { if (p.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true) }, FILES)
        return null
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == CAMERA) { TalkPage.get(this).picked(null, resultCode == RESULT_OK); return }
        if (requestCode != FILES) return
        val clip = data?.clipData
        val many = if (resultCode == RESULT_OK && clip != null && clip.itemCount > 0) Array<Uri>(clip.itemCount) { clip.getItemAt(it).uri } else null
        TalkPage.get(this).picked(many ?: WebChromeClient.FileChooserParams.parseResult(resultCode, data), false)
    }

    companion object {
        private const val FILES = 31
        private const val CAMERA = 32
    }
}
