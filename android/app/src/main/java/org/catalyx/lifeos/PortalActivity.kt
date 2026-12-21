package org.catalyx.lifeos

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.net.http.SslError
import android.os.Bundle
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.SslErrorHandler
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * TNPDCL's official website, opened inside the app. The household types its own service connection number and
 * CAPTCHA; the app never fills in or reads the form. The only thing the app does is catch the bill PDF that TNPDCL
 * sends back, and hand it to the LiFE-OS page, which uploads it for the server to check.
 *
 * Rules: only https pages on TNPDCL's sites load, the address is always shown at the top, and any certificate
 * problem stops the page.
 */
class PortalActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var address: TextView
    private lateinit var status: TextView

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)

        val density = resources.displayMetrics.density
        val pad = (12 * density).toInt()

        address = TextView(this).apply {
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#1B5237"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val cancel = Button(this).apply {
            text = "Cancel"
            setOnClickListener { finish() }
        }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(pad, pad / 2, pad / 2, pad / 2)
            setBackgroundColor(Color.parseColor("#EAF4EE"))
            addView(address)
            addView(cancel)
        }
        status = TextView(this).apply {
            textSize = 13f
            setPadding(pad, pad / 2, pad, pad / 2)
            text = "Enter your service connection number and the CAPTCHA, then download the bill. LiFE-OS does not see what you type."
        }
        web = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(bar)
            addView(status)
            addView(web)
        })

        web.settings.apply {
            javaScriptEnabled = true // TNPDCL's pages need it
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        CookieManager.getInstance().setAcceptCookie(true)
        // Only used to receive a bill that the TNPDCL page builds in memory (a "blob" download).
        web.addJavascriptInterface(PortalBridge(), "LifeOsPortal")

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (Config.isTnpdcl(request.url)) return false
                showStatus("LiFE-OS only opens TNPDCL's official website here. That link was blocked.", error = true)
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                showAddress(url)
            }

            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
                handler.cancel()
                showStatus("The connection to TNPDCL is not secure, so it was stopped. Check your network and try again.", error = true)
            }
        }

        web.setDownloadListener { url, userAgent, _, _, _ -> onDownload(url, userAgent) }

        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(Config.TNPDCL_START_URL)
    }

    private fun showAddress(url: String) {
        val uri = Uri.parse(url)
        val official = Config.isTnpdcl(uri)
        address.text = if (official) "\uD83D\uDD12 ${uri.host}  ·  TNPDCL official" else "⚠ ${uri.host ?: url}"
        address.setTextColor(Color.parseColor(if (official) "#1B5237" else "#B85F17"))
    }

    private fun showStatus(message: String, error: Boolean = false) {
        runOnUiThread {
            status.text = message
            status.setTextColor(Color.parseColor(if (error) "#B85F17" else "#333333"))
            status.visibility = View.VISIBLE
        }
    }

    private fun onDownload(url: String, userAgent: String) {
        val pageUrl = web.url ?: Config.TNPDCL_START_URL
        when {
            url.startsWith("blob:") -> {
                showStatus("Receiving your bill…")
                // Read the in-memory file in the page and pass it back as base64.
                val js = """
                    (function(){fetch(${quote(url)}).then(function(r){return r.blob();}).then(function(b){
                      var f=new FileReader();f.onloadend=function(){LifeOsPortal.onBlob(String(f.result).split(',')[1]||'',location.href);};f.readAsDataURL(b);
                    }).catch(function(){LifeOsPortal.onBlob('',location.href);});})();
                """.trimIndent()
                web.evaluateJavascript(js, null)
            }
            url.startsWith("data:") -> {
                val b64 = url.substringAfter("base64,", "")
                deliver(decode(b64), pageUrl)
            }
            Config.isTnpdcl(Uri.parse(url)) -> {
                showStatus("Downloading your bill from TNPDCL…")
                thread { fetchPdf(url, userAgent, pageUrl) }
            }
            else -> showStatus("That download is not from TNPDCL's website, so it was ignored.", error = true)
        }
    }

    /** Downloads the bill with the same session cookies the TNPDCL page is using. */
    private fun fetchPdf(url: String, userAgent: String, pageUrl: String) {
        try {
            val conn = URL(url).openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 20000
            conn.readTimeout = 30000
            conn.setRequestProperty("User-Agent", userAgent)
            conn.setRequestProperty("Referer", pageUrl)
            CookieManager.getInstance().getCookie(url)?.let { conn.setRequestProperty("Cookie", it) }
            val code = conn.responseCode
            if (code != 200) {
                showStatus("TNPDCL did not send the bill (code $code). Try the download button again.", error = true)
                return
            }
            val out = ByteArrayOutputStream()
            conn.inputStream.use { input ->
                val buf = ByteArray(16 * 1024)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    out.write(buf, 0, n)
                    if (out.size() > Config.MAX_PDF_BYTES) {
                        showStatus("That file is too large to be a bill.", error = true)
                        return
                    }
                }
            }
            deliver(out.toByteArray(), url)
        } catch (e: Exception) {
            showStatus("Could not download the bill. Check your connection and try again.", error = true)
        }
    }

    private fun deliver(bytes: ByteArray, sourceUrl: String) {
        if (!BillHandoff.looksLikePdf(bytes)) {
            showStatus("TNPDCL sent something that is not a PDF bill. If the bill opened on screen instead, save it to your phone and upload it on the Footprint page.", error = true)
            return
        }
        if (bytes.size > Config.MAX_PDF_BYTES) {
            showStatus("That file is too large to be a bill.", error = true)
            return
        }
        BillHandoff.put(bytes, sourceUrl)
        runOnUiThread {
            setResult(RESULT_OK)
            finish()
        }
    }

    private fun decode(b64: String): ByteArray = try {
        Base64.decode(b64, Base64.DEFAULT)
    } catch (_: IllegalArgumentException) {
        ByteArray(0)
    }

    private fun quote(s: String) = "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"

    inner class PortalBridge {
        @JavascriptInterface
        fun onBlob(base64: String, pageUrl: String) {
            if (!Config.isTnpdcl(Uri.parse(pageUrl))) {
                showStatus("That download is not from TNPDCL's website, so it was ignored.", error = true)
                return
            }
            deliver(decode(base64), pageUrl)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Back handling for a plain Activity")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
}
