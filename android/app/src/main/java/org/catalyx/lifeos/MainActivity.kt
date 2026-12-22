package org.catalyx.lifeos

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * The LiFE-OS website in a WebView, plus a small bridge so the page can open the TNPDCL screen and receive the
 * bill it downloads. The WebView only shows LiFE-OS pages; other links open in the phone's browser, so the bridge
 * is never exposed to another site.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this)
        setContentView(web)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Bridge(), "LifeOsAndroid")

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (Config.isAppUrl(request.url)) return false
                openOutside(request.url)
                return true
            }
        }

        // Photo and file pickers, used by the bill scanner and the photo proofs.
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return try {
                    startActivityForResult(params.createIntent(), REQ_FILE)
                    true
                } catch (e: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }

        val signIn = googleFinishUrl(intent)
        when {
            signIn != null -> web.loadUrl(signIn)
            savedInstanceState != null -> web.restoreState(savedInstanceState)
            else -> web.loadUrl(Config.APP_URL)
        }
    }

    /** The phone's browser hands a finished Google sign-in back with lifeos://google-signin?t=<one-time ticket>. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        googleFinishUrl(intent)?.let { web.loadUrl(it) }
    }

    private fun googleFinishUrl(intent: Intent?): String? {
        val data = intent?.data ?: return null
        if (data.scheme != "lifeos" || data.host != "google-signin") return null
        val ticket = data.getQueryParameter("t") ?: return null
        if (!TICKET.matches(ticket)) return null
        return Config.APP_URL.trimEnd('/') + "/api/v1/auth/google/finish?t=" + Uri.encode(ticket)
    }

    private fun openOutside(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
        }
    }

    /** Called from the LiFE-OS page. JavaScript calls arrive on a background thread. */
    inner class Bridge {
        @JavascriptInterface
        fun openTnpdcl() = openTnpdclPage(Config.DEFAULT_PAGE.key)

        /** Opens one of TNPDCL's pages by key: quickpay, einvoice, billstatus, ereceipt or payonline. */
        @JavascriptInterface
        fun openTnpdclPage(key: String) {
            val page = Config.TNPDCL_PAGES[key] ?: return
            runOnUiThread {
                if (Config.isAppUrl(Uri.parse(web.url ?: ""))) {
                    val intent = Intent(this@MainActivity, PortalActivity::class.java).putExtra(PortalActivity.EXTRA_PAGE, page.key)
                    startActivityForResult(intent, REQ_PORTAL)
                }
            }
        }

        @JavascriptInterface
        fun takeBill(): String = BillHandoff.takeJson()

        /**
         * Google does not allow its sign-in inside an app's WebView, so it runs in the phone's browser. When it
         * finishes, the browser opens lifeos://google-signin and the app signs in with that ticket.
         */
        @JavascriptInterface
        fun signInWithGoogle() {
            runOnUiThread {
                if (Config.isAppUrl(Uri.parse(web.url ?: ""))) openOutside(Uri.parse(Config.APP_URL.trimEnd('/') + "/api/v1/auth/google?from=app"))
            }
        }
    }

    @Deprecated("Plain Activity result, kept to avoid extra libraries")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        when (requestCode) {
            REQ_FILE -> {
                fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
                fileCallback = null
            }
            REQ_PORTAL -> if (resultCode == RESULT_OK && BillHandoff.hasBill()) {
                val onFootprint = Uri.parse(web.url ?: "").path?.startsWith("/footprint") == true
                if (onFootprint) {
                    web.evaluateJavascript("window.dispatchEvent(new Event('lifeos-official-bill'))", null)
                } else {
                    // The bill page picks up the waiting bill as soon as it loads.
                    web.loadUrl(Config.APP_URL.trimEnd('/') + "/footprint")
                }
            }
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

    companion object {
        private const val REQ_FILE = 1
        private const val REQ_PORTAL = 2
        private val TICKET = Regex("^[A-Za-z0-9._~-]{20,4000}$")
    }
}
