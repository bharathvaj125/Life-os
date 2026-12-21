package org.catalyx.lifeos

import android.net.Uri

/** Where the app is allowed to go. Everything else opens in the phone's own browser or is blocked. */
object Config {
    /** The LiFE-OS website, set at build time (see app/build.gradle.kts). */
    val APP_URL: String = BuildConfig.APP_URL

    /** TNPDCL's official sites. The bill screen opens nothing else. Keep in step with TNPDCL_HOSTS in src/lib/bills/tnpdcl.ts. */
    val TNPDCL_HOSTS = listOf("tnebnet.org", "tnebltd.gov.in", "tnpdcl.org")

    /** TNPDCL Quickpay: the household enters its service connection number and a CAPTCHA, and gets the bill. */
    const val TNPDCL_START_URL = "https://www.tnebnet.org/qwp/qpay"

    /** Largest bill PDF we accept. A TNPDCL bill is about 80 KB. */
    const val MAX_PDF_BYTES = 2 * 1024 * 1024

    private val app: Uri = Uri.parse(APP_URL)

    /** True for pages of the LiFE-OS site itself: same scheme, host and port. */
    fun isAppUrl(uri: Uri?): Boolean =
        uri != null && uri.scheme == app.scheme && uri.host == app.host && uri.port == app.port

    /** True only for https pages on TNPDCL's own sites. */
    fun isTnpdcl(uri: Uri?): Boolean {
        if (uri == null || uri.scheme != "https") return false
        val host = uri.host?.lowercase() ?: return false
        return TNPDCL_HOSTS.any { host == it || host.endsWith(".$it") }
    }
}
