package org.catalyx.lifeos

import android.util.Base64
import org.json.JSONObject

/**
 * Holds the bill PDF between the TNPDCL screen and the LiFE-OS page. It stays in the app's memory only, never on
 * shared storage, and is handed over once: taking it clears it.
 */
object BillHandoff {
    private class Bill(val bytes: ByteArray, val sourceUrl: String)

    @Volatile
    private var pending: Bill? = null

    fun put(bytes: ByteArray, sourceUrl: String) {
        pending = Bill(bytes, sourceUrl)
    }

    fun hasBill(): Boolean = pending != null

    /** JSON for the page: {"base64": ..., "sourceUrl": ..., "fileName": ...}, or "" when there is none. */
    @Synchronized
    fun takeJson(): String {
        val bill = pending ?: return ""
        pending = null
        return JSONObject()
            .put("base64", Base64.encodeToString(bill.bytes, Base64.NO_WRAP))
            .put("sourceUrl", bill.sourceUrl)
            .put("fileName", "tnpdcl-bill.pdf")
            .toString()
    }

    /** True when the bytes are a PDF file. */
    fun looksLikePdf(bytes: ByteArray): Boolean =
        bytes.size > 5 && String(bytes, 0, 5, Charsets.ISO_8859_1) == "%PDF-"
}
