package org.catalyx.lifeos

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * The LiFE-OS website in a WebView, plus a small bridge so the page can open the TNPDCL screen and receive the
 * bill it downloads. The WebView only shows LiFE-OS pages; other links open in the phone's browser, so the bridge
 * is never exposed to another site.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    /** A location request from the page, waiting for the person to answer Android's permission prompt. */
    private var pendingLocation: Pair<String, GeolocationPermissions.Callback>? = null
    /** A camera request from the page (proof photos), waiting for the person to answer Android's permission prompt. */
    private var pendingCamera: PermissionRequest? = null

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
            setGeolocationEnabled(true)
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.addJavascriptInterface(Bridge(), "LifeOsAndroid")

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (Config.isAppUrl(request.url)) return false
                openOutside(request.url)
                return true
            }

            // No signal, or the server is waking up: show a short note and keep trying, instead of Android's
            // plain "Webpage not available" screen that never comes back by itself.
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame && error.errorCode in RETRY_ERRORS && Config.isAppUrl(request.url)) {
                    showRetry(view, request.url.toString())
                }
            }
        }

        // The live camera for proof photos, location for the maps, and the file picker for bill PDFs.
        web.webChromeClient = object : WebChromeClient() {
            // Proof photos are taken with the live camera in the page (never from the gallery). Only LiFE-OS pages
            // may ask, and only for the camera.
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val camera = PermissionRequest.RESOURCE_VIDEO_CAPTURE
                    if (!Config.isAppUrl(request.origin) || !request.resources.contains(camera)) return@runOnUiThread request.deny()
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) return@runOnUiThread request.grant(arrayOf(camera))
                    pendingCamera?.deny()
                    pendingCamera = request
                    requestPermissions(arrayOf(Manifest.permission.CAMERA), REQ_CAMERA)
                }
            }

            // "Use my location" on the solar map and the vendor map. Only LiFE-OS pages may ask.
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (!Config.isAppUrl(Uri.parse(origin))) return callback.invoke(origin, false, false)
                if (hasLocationPermission()) return callback.invoke(origin, true, false)
                pendingLocation = origin to callback
                requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQ_LOCATION)
            }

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
        val shared = takeSharedIntent(intent)
        when {
            signIn != null -> web.loadUrl(signIn)
            shared -> web.loadUrl(Config.APP_URL.trimEnd('/') + "/footprint#lpg")
            savedInstanceState != null -> web.restoreState(savedInstanceState)
            else -> web.loadUrl(Config.APP_URL)
        }
    }

    private fun hasLocationPermission() =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Reads the gas refill SMS off the main thread, then tells the page they are ready (see GasSms). */
    private fun readGasSms() {
        Thread {
            val json = try { GasSms.find(this) } catch (_: Exception) { null }
            if (json != null) GasSms.put(json) else GasSms.denied()
            runOnUiThread { web.evaluateJavascript("window.dispatchEvent(new Event('lifeos-gas-sms'))", null) }
        }.start()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_SMS) {
            if (grantResults.any { it == PackageManager.PERMISSION_GRANTED }) readGasSms()
            else {
                GasSms.denied()
                web.evaluateJavascript("window.dispatchEvent(new Event('lifeos-gas-sms'))", null)
            }
            return
        }
        if (requestCode == REQ_CAMERA) {
            val request = pendingCamera ?: return
            pendingCamera = null
            if (grantResults.any { it == PackageManager.PERMISSION_GRANTED }) request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) else request.deny()
            return
        }
        if (requestCode != REQ_LOCATION) return
        val (origin, callback) = pendingLocation ?: return
        pendingLocation = null
        callback.invoke(origin, grantResults.any { it == PackageManager.PERMISSION_GRANTED }, false)
    }

    /** A small built-in page that retries the address every few seconds, and at once when the phone is back online. */
    private fun showRetry(view: WebView, url: String) {
        val target = JSONObject.quote(url)
        val html = """
            <!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
            <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fbf8f3;color:#0b2519;font-family:system-ui,Roboto,sans-serif;text-align:center;padding:24px}
            main{max-width:420px}h1{font-size:24px;margin:0 0 12px}p{line-height:1.55;margin:0 0 20px;color:#3d4f45}
            button{font:inherit;font-weight:650;background:#d97724;color:#fff;border:0;border-radius:10px;padding:12px 22px}</style></head>
            <body><main><h1 id="t">Connecting to LiFE-OS…</h1><p id="m">LiFE-OS did not answer yet. It may be waking up, which can take up to a minute. Trying again by itself.</p>
            <button onclick="go()">Try now</button></main>
            <script>
              function go(){ location.replace($target); }
              if (!navigator.onLine) { document.getElementById('t').textContent = 'You are offline'; document.getElementById('m').textContent = 'Turn on mobile data or Wi-Fi. LiFE-OS opens by itself when you are back online.'; }
              window.addEventListener('online', go);
              setInterval(function(){ if (navigator.onLine) go(); }, 5000);
            </script></body></html>
        """.trimIndent()
        view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
    }

    /** The phone's browser hands a finished Google sign-in back with lifeos://google-signin?t=<one-time ticket>. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        googleFinishUrl(intent)?.let { web.loadUrl(it) }
        if (takeSharedIntent(intent)) {
            val onFootprint = Config.isAppUrl(Uri.parse(web.url ?: "")) && Uri.parse(web.url ?: "").path?.startsWith("/footprint") == true
            if (onFootprint) web.evaluateJavascript("window.dispatchEvent(new Event('lifeos-shared-text'))", null)
            else web.loadUrl(Config.APP_URL.trimEnd('/') + "/footprint#lpg")
        }
    }

    /** A gas refill SMS shared from the Messages app ("Share" → LiFE-OS). Kept in memory until the page takes it. */
    private fun takeSharedIntent(intent: Intent?): Boolean {
        if (intent?.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return false
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
        if (text.isEmpty()) return false
        SharedText.put(text)
        intent.action = null // handled once, not again after a screen rotation
        return true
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

        /** Opens an Andhra Pradesh DISCOM page by key (see Config.AP_PAGES). */
        @JavascriptInterface
        fun openApPage(key: String) {
            if (Config.AP_PAGES[key] == null) return
            runOnUiThread {
                if (Config.isAppUrl(Uri.parse(web.url ?: ""))) {
                    startActivityForResult(Intent(this@MainActivity, MeterPortalActivity::class.java).putExtra(MeterPortalActivity.EXTRA_PAGE, key), REQ_METER)
                }
            }
        }

        /** The DISCOM page the household chose to send, as JSON, or "". */
        @JavascriptInterface
        fun takeMeterPage(): String = MeterHandoff.takeJson()

        /** Text shared into the app (a gas refill SMS), or "". */
        @JavascriptInterface
        fun takeSharedText(): String = SharedText.take()

        /**
         * "Find my gas SMS": asks for the SMS permission the first time, then picks only the gas refill SMS from the
         * inbox (see GasSms). The page is told with a 'lifeos-gas-sms' event and calls takeGasSms().
         */
        @JavascriptInterface
        fun findGasSms() {
            runOnUiThread {
                if (!Config.isAppUrl(Uri.parse(web.url ?: ""))) return@runOnUiThread
                if (checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED) readGasSms()
                else requestPermissions(arrayOf(Manifest.permission.READ_SMS), REQ_SMS)
            }
        }

        /** The gas SMS found, as JSON {denied, messages: [{text, sender, receivedOn}]}, or "". */
        @JavascriptInterface
        fun takeGasSms(): String = GasSms.take()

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
            REQ_METER -> if (resultCode == RESULT_OK && MeterHandoff.has()) {
                val onFootprint = Uri.parse(web.url ?: "").path?.startsWith("/footprint") == true
                if (onFootprint) web.evaluateJavascript("window.dispatchEvent(new Event('lifeos-meter-page'))", null)
                else web.loadUrl(Config.APP_URL.trimEnd('/') + "/footprint#bill")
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
        private const val REQ_LOCATION = 3
        private const val REQ_CAMERA = 4
        private const val REQ_METER = 5
        private const val REQ_SMS = 6
        private val RETRY_ERRORS = setOf(
            WebViewClient.ERROR_HOST_LOOKUP, WebViewClient.ERROR_CONNECT, WebViewClient.ERROR_TIMEOUT,
            WebViewClient.ERROR_IO, WebViewClient.ERROR_UNKNOWN,
        )
        private val TICKET = Regex("^[A-Za-z0-9._~-]{20,4000}$")
    }
}
