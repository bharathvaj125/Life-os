package org.catalyx.lifeos

import android.net.Uri

/** Where the app is allowed to go. Everything else opens in the phone's own browser or is blocked. */
object Config {
    /** The LiFE-OS website, set at build time (see app/build.gradle.kts). */
    val APP_URL: String = BuildConfig.APP_URL

    /** TNPDCL's official sites. The TNPDCL screen opens nothing else, except bank pages while paying. Keep in step with TNPDCL_HOSTS in src/lib/bills/tnpdcl.ts. */
    val TNPDCL_HOSTS = listOf("tnebnet.org", "tnebltd.gov.in", "tnpdcl.org")

    /**
     * One of TNPDCL's own consumer pages.
     * @param payment the page leads to a payment, so bank and UPI pages may open after it.
     * @param billCheck a PDF from this page is likely the bill, so the app offers to check it in LiFE-OS.
     */
    class TnpdclPage(val key: String, val title: String, val url: String, val hint: String, val payment: Boolean, val billCheck: Boolean)

    /** TNPDCL's pages, as linked from https://www.tnpdcl.org/en/tnpdcl/. Keep in step with TNPDCL_SERVICES in src/lib/bills/tnpdcl.ts. */
    val TNPDCL_PAGES: Map<String, TnpdclPage> = listOf(
        TnpdclPage(
            "quickpay", "Quick Pay", "https://www.tnebnet.org/qwp/qpay",
            "Enter your service connection number and the CAPTCHA. You can pay the bill or download it.",
            payment = true, billCheck = true,
        ),
        TnpdclPage(
            "einvoice", "Bill PDF (e-Invoice)", "https://www.tnebnet.org/awp/einvoice",
            "Enter your service connection number to download the bill as a PDF.",
            payment = false, billCheck = true,
        ),
        TnpdclPage(
            "billstatus", "Bill status", "https://www.tnebltd.gov.in/BillStatus/billstatus.xhtml",
            "Enter your service connection number, registered mobile number and the CAPTCHA to see the latest bill.",
            payment = false, billCheck = true,
        ),
        TnpdclPage(
            "ereceipt", "Payment receipts", "https://www.tnebnet.org/awp/ereceipt",
            "Download the receipt for a bill you paid online. Receipts are saved to your phone.",
            payment = false, billCheck = false,
        ),
        TnpdclPage(
            "payonline", "My TNPDCL account", "https://www.tnebnet.org/awp/login",
            "Log in with your TNPDCL account to pay and see past bills and payments.",
            payment = true, billCheck = true,
        ),
    ).associateBy { it.key }

    /** The page opened when none is named: Quick Pay. */
    val DEFAULT_PAGE: TnpdclPage = TNPDCL_PAGES.getValue("quickpay")

    /** Largest PDF we accept. A TNPDCL bill is about 80 KB. */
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
