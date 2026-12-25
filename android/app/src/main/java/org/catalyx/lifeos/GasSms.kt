package org.catalyx.lifeos

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * Finds the cooking gas refill SMS in the phone's inbox, only after the household taps "Find my gas SMS" and allows
 * the SMS permission. Only messages that name a gas company (Indane, HP Gas, Bharat Gas) and talk about a refill are
 * picked, and only from named senders: companies in India send SMS from short named senders, not phone numbers, so
 * a forwarded or typed message from a person is left out. Nothing else in the inbox is read out or sent. The page
 * shows what was found, and the household chooses what to send.
 */
object GasSms {
    private val BRAND = Regex("\\b(indane|iocl|indian ?oil|hp ?gas|hpcl|bharat ?gas|bpcl)\\b", RegexOption.IGNORE_CASE)
    private val REFILL = Regex("\\b(refill|cylinder|booking|booked|cash ?memo|deliver(ed|y)?)\\b", RegexOption.IGNORE_CASE)
    private const val DAYS = 130L
    private const val MAX = 25

    @Volatile
    private var pending: String? = null

    fun find(context: Context): String {
        val since = System.currentTimeMillis() - DAYS * 24 * 3600 * 1000
        val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("Asia/Kolkata") }
        val found = JSONArray()
        val seen = HashSet<String>()
        context.contentResolver.query(
            Uri.parse("content://sms/inbox"),
            arrayOf("address", "body", "date"),
            "date > ?",
            arrayOf(since.toString()),
            "date DESC",
        )?.use { c ->
            val iAddress = c.getColumnIndex("address")
            val iBody = c.getColumnIndex("body")
            val iDate = c.getColumnIndex("date")
            while (c.moveToNext() && found.length() < MAX) {
                val sender = c.getString(iAddress) ?: continue
                val body = c.getString(iBody) ?: continue
                if (!sender.any { it.isLetter() }) continue
                if (!BRAND.containsMatchIn(body) || !REFILL.containsMatchIn(body)) continue
                val text = body.replace(Regex("\\s+"), " ").trim()
                if (text.length < 20 || !seen.add(text)) continue
                found.put(JSONObject().put("text", text.take(1500)).put("sender", sender.take(20)).put("receivedOn", day.format(c.getLong(iDate))))
            }
        }
        return JSONObject().put("denied", false).put("messages", found).toString()
    }

    fun put(json: String) {
        pending = json
    }

    fun denied() {
        pending = JSONObject().put("denied", true).put("messages", JSONArray()).toString()
    }

    @Synchronized
    fun take(): String {
        val t = pending ?: return ""
        pending = null
        return t
    }
}
