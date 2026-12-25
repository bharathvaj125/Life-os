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

    /**
     * An Andhra Pradesh DISCOM page. The household signs in or enters its service number itself; the app only sends
     * the page's text to LiFE-OS when the household taps "Send this page". Keep in step with AP_PAGES in
     * src/lib/bills/ap-discoms.ts.
     */
    class ApPage(val key: String, val discom: String, val title: String, val url: String, val hint: String)

    /** Each DISCOM's own sites. APCPDCL's smart-meter portal is run for it on aeslami-apcp.com. */
    val AP_HOSTS: Map<String, List<String>> = mapOf(
        "APSPDCL" to listOf("apspdcl.in"),
        "APCPDCL" to listOf("apcpdcl.in", "aeslami-apcp.com"),
        "APEPDCL" to listOf("apeasternpower.com"),
    )

    val AP_PAGES: Map<String, ApPage> = listOf(
        ApPage("apcpdcl-smart", "APCPDCL", "APCPDCL smart meter", "https://cportal.aeslami-apcp.com/", "Log in with your consumer ID and password. Open your usage, then tap Send this page."),
        ApPage("apcpdcl-bill", "APCPDCL", "APCPDCL bill", "https://www.apcpdcl.in/ConsumerDashboard/serviceDetails.jsp", "Enter your service number and the sum shown. When the bill details show, tap Send this page."),
        ApPage("apspdcl-bill", "APSPDCL", "APSPDCL bill", "https://www.apspdcl.in/ConsumerDashboard/serviceDetails.jsp", "Enter your 13-digit service number, mobile number and the sum shown. When the bill details show, tap Send this page."),
        ApPage("apspdcl-login", "APSPDCL", "APSPDCL account", "https://www.apspdcl.in/ConsumerDashboard/login.jsp", "Log in, open your consumption or bill page, then tap Send this page."),
        ApPage("apepdcl-bill", "APEPDCL", "APEPDCL bill", "https://www.apeasternpower.com/viewBillDetailsMain", "Enter your service number. When the bill details show, tap Send this page."),
    ).associateBy { it.key }

    /** True only for https pages on that DISCOM's own sites. */
    fun isApHost(discom: String, uri: Uri?): Boolean {
        if (uri == null || uri.scheme != "https") return false
        val host = uri.host?.lowercase() ?: return false
        return AP_HOSTS[discom].orEmpty().any { host == it || host.endsWith(".$it") }
    }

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
