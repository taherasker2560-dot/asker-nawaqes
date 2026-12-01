package com.askerpharmacy.work

import java.net.HttpURLConnection
import java.net.URL

/** The two small calls of the app (never on the main thread). */
object Net {
    /** POST a JSON body to the server's work function; returns (status, text), status 0 = no network. */
    fun post(body: String): kotlin.Pair<Int, String> = try {
        val c = URL(Plain.FN).openConnection() as HttpURLConnection
        c.requestMethod = "POST"
        c.connectTimeout = 15000
        c.readTimeout = 20000
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json")
        c.setRequestProperty("Origin", Plain.ORIGIN)
        c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val code = c.responseCode
        val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
        c.disconnect()
        kotlin.Pair(code, text.take(4000))
    } catch (e: Exception) {
        kotlin.Pair(0, e.toString())
    }

    /** GET a small text file (the newest app's build number); null on any failure. */
    fun get(url: String): String? = try {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 10000
        c.readTimeout = 10000
        c.instanceFollowRedirects = true
        val t = if (c.responseCode in 200..299) c.inputStream.bufferedReader().use { it.readText() } else null
        c.disconnect()
        t?.take(2000)
    } catch (e: Exception) {
        null
    }
}
