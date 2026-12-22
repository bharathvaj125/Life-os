package org.catalyx.lifeos

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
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
 * CAPTCHA; the app never fills in the form. It catches the bill PDF that TNPDCL sends back and hands it to the
 * LiFE-OS page, which uploads it for the server to check. To fetch a bill that comes as the answer to a form, it keeps
 * a copy of the last form sent to TNPDCL (never the CAPTCHA login form) in memory, and re-sends it only to TNPDCL.
 *
 * The screen opens one of TNPDCL's own pages (Config.TNPDCL_PAGES), picked on the LiFE-OS page. A PDF that looks like
 * the bill can be checked in LiFE-OS or saved to the phone; receipts are saved to the phone.
 *
 * Rules: only https pages on TNPDCL's sites load, the address is always shown at the top, and any certificate
 * problem stops the page. On the pages that lead to a payment, bank and payment-gateway pages may also open (shown
 * in orange with their own address), and UPI links open the phone's UPI app. Bills and forms are only taken from
 * TNPDCL's own pages.
 */
class PortalActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var address: TextView
    private lateinit var status: TextView
    private lateinit var page: Config.TnpdclPage

    /** The address the WebView is showing now, kept here because the JavaScript bridge runs off the UI thread. */
    @Volatile private var currentUrl: String = ""

    /** A PDF waiting to be saved through the system "save as" screen (Android 9 and older). */
    private var pendingSave: ByteArray? = null

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        page = Config.TNPDCL_PAGES[intent.getStringExtra(EXTRA_PAGE)] ?: Config.DEFAULT_PAGE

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
            text = page.hint + if (page.billCheck) " Only a bill PDF you choose is sent to LiFE-OS." else ""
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
                val uri = request.url
                if (Config.isTnpdcl(uri)) return false
                val scheme = uri.scheme?.lowercase()
                if (page.payment && scheme == "https") return false // the bank or payment gateway TNPDCL sends you to
                if (page.payment && (scheme == "upi" || scheme == "intent")) {
                    openPaymentApp(uri)
                    return true
                }
                showStatus("LiFE-OS only opens TNPDCL's official website here. That link was blocked.", error = true)
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                currentUrl = url
                showAddress(url)
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                currentUrl = url
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (Config.isTnpdcl(Uri.parse(url))) view.evaluateJavascript(FORM_WATCH_JS, null)
            }

            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
                handler.cancel()
                showStatus("The connection to TNPDCL is not secure, so it was stopped. Check your network and try again.", error = true)
            }
        }

        web.setDownloadListener { url, userAgent, _, _, _ -> onDownload(url, userAgent) }

        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(page.url)
    }

    /** Opens a UPI payment in the phone's UPI app (GPay, PhonePe, Paytm, BHIM…). Only UPI and browsable apps are allowed. */
    private fun openPaymentApp(uri: Uri) {
        try {
            val intent = if (uri.scheme == "intent") Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME) else Intent(Intent.ACTION_VIEW, uri)
            intent.addCategory(Intent.CATEGORY_BROWSABLE)
            intent.component = null
            intent.selector = null
            startActivity(intent)
        } catch (_: Exception) {
            showStatus("No UPI app was found on this phone. Choose another way to pay on the page.", error = true)
        }
    }

    private fun showAddress(url: String) {
        val uri = Uri.parse(url)
        val official = Config.isTnpdcl(uri)
        address.text = when {
            official -> "\uD83D\uDD12 ${uri.host}  ·  TNPDCL official"
            page.payment && uri.scheme == "https" -> "\uD83D\uDD12 ${uri.host}  ·  payment page"
            else -> "⚠ ${uri.host ?: url}"
        }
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
        val pageUrl = web.url ?: page.url
        if (!Config.isTnpdcl(Uri.parse(pageUrl))) {
            showStatus("That download is not from TNPDCL's website, so it was ignored.", error = true)
            return
        }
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

    /**
     * Downloads the bill with the same session cookies the TNPDCL page is using. TNPDCL's site (JSF) often sends the
     * bill as the answer to a form POST; a plain GET of that address gives an error page. So if the download address
     * is the address of the last form the page sent, the same form is sent again (to TNPDCL only).
     */
    private fun fetchPdf(url: String, userAgent: String, pageUrl: String) {
        try {
            val post = lastPost?.takeIf { sameAddress(it.action, url) }
            var target = url
            var conn: HttpURLConnection
            var code: Int
            var hops = 0
            while (true) {
                conn = URL(target).openConnection() as HttpURLConnection
                conn.instanceFollowRedirects = false
                conn.connectTimeout = 20000
                conn.readTimeout = 30000
                conn.setRequestProperty("User-Agent", userAgent)
                conn.setRequestProperty("Referer", pageUrl)
                CookieManager.getInstance().getCookie(target)?.let { conn.setRequestProperty("Cookie", it) }
                if (post != null && hops == 0) {
                    val body = post.body.toByteArray(Charsets.UTF_8)
                    conn.requestMethod = "POST"
                    conn.doOutput = true
                    conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                    conn.outputStream.use { it.write(body) }
                }
                code = conn.responseCode
                val next = conn.getHeaderField("Location")
                if (code in 301..308 && next != null && hops < 3) {
                    val resolved = URL(URL(target), next).toString()
                    if (!Config.isTnpdcl(Uri.parse(resolved))) {
                        showStatus("TNPDCL sent the download somewhere else, so it was stopped.", error = true)
                        return
                    }
                    target = resolved
                    hops++
                    continue
                }
                break
            }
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
            showStatus("TNPDCL sent something that is not a PDF. If the bill opened on screen instead, use the page's own print or download button.", error = true)
            return
        }
        if (bytes.size > Config.MAX_PDF_BYTES) {
            showStatus("That file is too large to be a bill.", error = true)
            return
        }
        runOnUiThread {
            if (!page.billCheck) {
                savePdf(bytes)
                return@runOnUiThread
            }
            AlertDialog.Builder(this)
                .setTitle("PDF from TNPDCL")
                .setMessage("Check this bill in LiFE-OS, or just save it to your phone?")
                .setPositiveButton("Check in LiFE-OS") { _, _ ->
                    BillHandoff.put(bytes, sourceUrl)
                    setResult(RESULT_OK)
                    finish()
                }
                .setNeutralButton("Save to phone") { _, _ -> savePdf(bytes) }
                .setNegativeButton("Cancel", null)
                .show()
        }
    }

    /** Saves the PDF to Downloads/LiFE-OS (Android 10+), or through the system "save as" screen on older phones. */
    private fun savePdf(bytes: ByteArray) {
        val name = "tnpdcl-${page.key}-" + SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date()) + ".pdf"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                    put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/LiFE-OS")
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: throw IllegalStateException()
                contentResolver.openOutputStream(uri)?.use { it.write(bytes) } ?: throw IllegalStateException()
                saved(uri, "Downloads › LiFE-OS › $name")
            } catch (_: Exception) {
                showStatus("Could not save the PDF to your phone.", error = true)
            }
        } else {
            pendingSave = bytes
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "application/pdf"
                putExtra(Intent.EXTRA_TITLE, name)
            }
            try {
                startActivityForResult(intent, REQ_SAVE)
            } catch (_: ActivityNotFoundException) {
                pendingSave = null
                showStatus("This phone has no screen for saving files.", error = true)
            }
        }
    }

    private fun saved(uri: Uri, where: String) {
        Toast.makeText(this, "Saved to $where", Toast.LENGTH_LONG).show()
        showStatus("Saved to $where. Tap here to open it.")
        status.setOnClickListener {
            try {
                startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/pdf").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
            } catch (_: ActivityNotFoundException) {
                showStatus("No PDF viewer was found on this phone. The file is in your Downloads.", error = true)
            }
        }
    }

    @Deprecated("Plain Activity result, kept to avoid extra libraries")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_SAVE) return
        val bytes = pendingSave
        pendingSave = null
        val uri = data?.data
        if (resultCode != RESULT_OK || bytes == null || uri == null) return
        try {
            contentResolver.openOutputStream(uri)?.use { it.write(bytes) } ?: throw IllegalStateException()
            saved(uri, "the folder you picked")
        } catch (_: Exception) {
            showStatus("Could not save the PDF to your phone.", error = true)
        }
    }

    private fun decode(b64: String): ByteArray = try {
        Base64.decode(b64, Base64.DEFAULT)
    } catch (_: IllegalArgumentException) {
        ByteArray(0)
    }

    private fun quote(s: String) = "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"

    private class PostRecord(val action: String, val body: String)

    /** The last form the TNPDCL page sent (not the CAPTCHA login form). Kept in memory only, and only re-sent to TNPDCL. */
    @Volatile private var lastPost: PostRecord? = null

    private fun sameAddress(a: String, b: String): Boolean {
        fun clean(s: String) = s.substringBefore('#').trimEnd('/')
        return clean(a) == clean(b)
    }

    inner class PortalBridge {
        @JavascriptInterface
        fun onFormPost(action: String, body: String, pageUrl: String) {
            val uri = Uri.parse(action)
            // Check the page the WebView really shows, not only the address the page script reports.
            if (!Config.isTnpdcl(Uri.parse(currentUrl)) || !Config.isTnpdcl(Uri.parse(pageUrl)) || !Config.isTnpdcl(uri)) return
            if (uri.path?.endsWith("/logincheck") == true) return // never keep the CAPTCHA login form
            if (body.length > 200_000) return
            lastPost = PostRecord(action, body)
        }

        @JavascriptInterface
        fun onBlob(base64: String, pageUrl: String) {
            if (!Config.isTnpdcl(Uri.parse(currentUrl)) || !Config.isTnpdcl(Uri.parse(pageUrl))) {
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

    companion object {
        /** Intent extra: the key of the TNPDCL page to open (see Config.TNPDCL_PAGES). */
        const val EXTRA_PAGE = "page"
        private const val REQ_SAVE = 10

        /**
         * Notes each form the TNPDCL page sends (method POST, plain encoding), so a bill that comes back as the answer
         * to that form can be fetched again with the same data. It does not change or block anything on the page.
         */
        private val FORM_WATCH_JS = """
            (function(){
              if (window.__lifeosWatch) return; window.__lifeosWatch = true;
              function note(form, submitter){
                try {
                  if (!form || String(form.method).toLowerCase() !== 'post') return;
                  if (form.enctype && form.enctype.indexOf('multipart') >= 0) return;
                  var fd = new FormData(form);
                  if (submitter && submitter.name) fd.append(submitter.name, submitter.value || '');
                  var p = new URLSearchParams(); fd.forEach(function(v,k){ if (typeof v === 'string') p.append(k, v); });
                  LifeOsPortal.onFormPost(form.action || location.href, p.toString(), location.href);
                } catch (e) {}
              }
              document.addEventListener('submit', function(e){ note(e.target, e.submitter); }, true);
              var orig = HTMLFormElement.prototype.submit;
              HTMLFormElement.prototype.submit = function(){ note(this, null); return orig.apply(this, arguments); };
            })();
        """.trimIndent()
    }

    @Deprecated("Back handling for a plain Activity")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
}
